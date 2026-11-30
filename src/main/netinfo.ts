import { readdirSync, readFileSync, readlinkSync } from 'fs'
import os from 'os'
import type { ListenSocket, NetInterface, Neighbor, NetworkInfo, RouteEntry } from '../shared/types'
import { runElevated } from './elevate'
import { logger } from './logger'

const read = (path: string): string => {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return ''
  }
}

/** Data lines of a /proc table, header skipped, split on whitespace. */
const rows = (text: string): string[][] =>
  text
    .split('\n')
    .slice(1)
    .map((l) => l.trim().split(/\s+/))
    .filter((r) => r.length > 1)

/** /proc/net hex IPv4 ("0102A8C0" = 192.168.2.1): little-endian on x86 and ARM. */
export function hexToIpv4(hex: string): string {
  return [6, 4, 2, 0].map((i) => parseInt(hex.slice(i, i + 2), 16)).join('.')
}

/** /proc/net/tcp6 hex IPv6: four 32-bit words, each little-endian. */
export function hexToIpv6Words(hex: string): string {
  const bytes: string[] = []
  for (let w = 0; w < 32; w += 8) {
    const word = hex.slice(w, w + 8)
    bytes.push(word.slice(6, 8), word.slice(4, 6), word.slice(2, 4), word.slice(0, 2))
  }
  return compressIpv6(bytes.join(''))
}

/** /proc/net/ipv6_route hex IPv6: plain big-endian. */
export function compressIpv6(hex: string): string {
  const groups = hex.match(/.{4}/g)!.map((g) => parseInt(g, 16).toString(16))
  // IPv4-mapped (::ffff:a.b.c.d) reads better in dotted form.
  if (groups.slice(0, 5).every((g) => g === '0') && groups[5] === 'ffff') {
    const v4 = hex.slice(24)
    return `::ffff:${[0, 2, 4, 6].map((i) => parseInt(v4.slice(i, i + 2), 16)).join('.')}`
  }
  // Longest run of zero groups becomes "::".
  let best = [-1, 0]
  for (let i = 0; i < 8;) {
    let j = i
    while (j < 8 && groups[j] === '0') j++
    if (j - i > best[1]) best = [i, j - i]
    i = j > i ? j : i + 1
  }
  if (best[1] < 2) return groups.join(':')
  return `${groups.slice(0, best[0]).join(':')}::${groups.slice(best[0] + best[1]).join(':')}`
}

const maskBits = (hexMask: string): number =>
  parseInt(hexMask, 16).toString(2).replace(/0/g, '').length

function flagText(flags: number): string {
  return [
    [0x1, 'U'],
    [0x2, 'G'],
    [0x4, 'H'],
    [0x200, 'R']
  ]
    .filter(([bit]) => flags & (bit as number))
    .map(([, c]) => c)
    .join('')
}

export function parseRoutes(v4: string, v6: string): RouteEntry[] {
  const out: RouteEntry[] = rows(v4).map((r) => ({
    family: 4,
    destination: `${hexToIpv4(r[1])}/${maskBits(r[7])}`,
    gateway: hexToIpv4(r[2]),
    iface: r[0],
    metric: Number(r[6]),
    flags: flagText(parseInt(r[3], 16))
  }))
  // ipv6_route has no header; fields: dst dstlen src srclen nexthop metric refcnt use flags iface
  for (const r of v6
    .split('\n')
    .map((l) => l.trim().split(/\s+/))
    .filter((r) => r.length >= 10)) {
    const flags = parseInt(r[8], 16)
    // Match `ip -6 route`: leave out the local table (own addresses), multicast ff00::/8 and the
    // kernel's catch-all reject route on lo.
    if (flags & 0x80000000 || r[0].startsWith('ff') || (r[9] === 'lo' && flags & 0x200)) continue
    out.push({
      family: 6,
      destination: `${compressIpv6(r[0])}/${parseInt(r[1], 16)}`,
      gateway: compressIpv6(r[4]),
      iface: r[9],
      metric: parseInt(r[5], 16),
      flags: flagText(flags)
    })
  }
  return out
}

/**
 * Listening TCP sockets (state 0A) and bound UDP sockets (no remote peer) from /proc/net.
 * `inodes` maps socket inodes to their process; only the user's own processes are visible.
 */
export function parseSockets(
  tables: Record<ListenSocket['proto'], string>,
  users: Map<number, string>,
  inodes: Map<number, { pid: number; process: string; cmdline: string }>
): ListenSocket[] {
  const out: ListenSocket[] = []
  for (const proto of ['tcp', 'tcp6', 'udp', 'udp6'] as const) {
    for (const r of rows(tables[proto])) {
      const [local, remote, state] = [r[1], r[2], r[3]]
      if (proto.startsWith('tcp') ? state !== '0A' : !/:0000$/.test(remote)) continue
      const [addrHex, portHex] = local.split(':')
      const uid = Number(r[7])
      const inode = Number(r[9])
      out.push({
        proto,
        address: proto.endsWith('6') ? hexToIpv6Words(addrHex) : hexToIpv4(addrHex),
        port: parseInt(portHex, 16),
        user: users.get(uid) ?? String(uid),
        inode,
        ...inodes.get(inode)
      })
    }
  }
  return out.sort((a, b) => a.port - b.port || a.proto.localeCompare(b.proto))
}

/** socket inode → owning process, for every process whose fds we may read. */
function socketOwners(): Map<number, { pid: number; process: string; cmdline: string }> {
  const map = new Map<number, { pid: number; process: string; cmdline: string }>()
  for (const pid of readdirSync('/proc').filter((d) => /^\d+$/.test(d))) {
    let fds: string[]
    try {
      fds = readdirSync(`/proc/${pid}/fd`)
    } catch {
      continue // another user's process
    }
    let info: { pid: number; process: string; cmdline: string } | undefined
    for (const fd of fds) {
      let link: string
      try {
        link = readlinkSync(`/proc/${pid}/fd/${fd}`)
      } catch {
        continue
      }
      const m = link.match(/^socket:\[(\d+)\]$/)
      if (!m) continue
      info ??= {
        pid: Number(pid),
        process: read(`/proc/${pid}/comm`).trim(),
        cmdline: read(`/proc/${pid}/cmdline`).split('\0').join(' ').trim()
      }
      map.set(Number(m[1]), info)
    }
  }
  return map
}

function passwdUsers(): Map<number, string> {
  return new Map(
    read('/etc/passwd')
      .split('\n')
      .map((l) => l.split(':'))
      .filter((f) => f.length > 2)
      .map((f) => [Number(f[2]), f[0]] as [number, string])
  )
}

function interfaces(): NetInterface[] {
  const addrs = os.networkInterfaces()
  let names: string[]
  try {
    names = readdirSync('/sys/class/net')
  } catch {
    names = Object.keys(addrs)
  }
  const num = (path: string): number => Number(read(path).trim()) || 0
  return names
    .map((name) => {
      const sys = `/sys/class/net/${name}`
      let virtual = false
      try {
        virtual = readlinkSync(sys).includes('/virtual/')
      } catch {
        // not in sysfs
      }
      const speed = Number(read(`${sys}/speed`).trim())
      return {
        name,
        state: read(`${sys}/operstate`).trim() || 'unknown',
        mac: read(`${sys}/address`).trim() || addrs[name]?.[0]?.mac || '',
        mtu: num(`${sys}/mtu`),
        speed: speed > 0 ? speed : undefined,
        virtual,
        rxBytes: num(`${sys}/statistics/rx_bytes`),
        txBytes: num(`${sys}/statistics/tx_bytes`),
        addresses: (addrs[name] ?? []).map((a) => ({
          family: a.family,
          address: a.address,
          netmask: a.netmask,
          cidr: a.cidr ?? ''
        }))
      }
    })
    .sort((a, b) => {
      // Up hardware interfaces first, loopback and down ones last.
      const rank = (i: NetInterface): number =>
        (i.name === 'lo' ? 4 : 0) + (i.state === 'up' ? 0 : 2) + (i.virtual ? 1 : 0)
      return rank(a) - rank(b) || a.name.localeCompare(b.name)
    })
}

export function parseNeighbors(arp: string): Neighbor[] {
  return rows(arp)
    .filter((r) => r[3] !== '00:00:00:00:00:00')
    .map((r) => ({ ip: r[0], mac: r[3], iface: r[5] }))
}

export function parseResolvConf(text: string): { nameservers: string[]; search: string[] } {
  const lines = text.split('\n').map((l) => l.trim().split(/\s+/))
  return {
    nameservers: lines.filter((l) => l[0] === 'nameserver').map((l) => l[1]),
    search: lines.filter((l) => l[0] === 'search' || l[0] === 'domain').flatMap((l) => l.slice(1))
  }
}

export function getNetworkInfo(): NetworkInfo {
  const resolv = parseResolvConf(read('/etc/resolv.conf'))
  // With systemd-resolved, resolv.conf points at a local stub; the real servers are here.
  const upstream = parseResolvConf(read('/run/systemd/resolve/resolv.conf')).nameservers
  return {
    hostname: os.hostname(),
    interfaces: interfaces(),
    routes: parseRoutes(read('/proc/net/route'), read('/proc/net/ipv6_route')),
    sockets: parseSockets(
      {
        tcp: read('/proc/net/tcp'),
        tcp6: read('/proc/net/tcp6'),
        udp: read('/proc/net/udp'),
        udp6: read('/proc/net/udp6')
      },
      passwdUsers(),
      socketOwners()
    ),
    neighbors: parseNeighbors(read('/proc/net/arp')),
    dns: { ...resolv, upstream }
  }
}

/** `ss -tulpnH` line → key "proto port" and the first owning process. */
export function parseSsProcesses(out: string): Map<string, { pid: number; process: string }> {
  const map = new Map<string, { pid: number; process: string }>()
  for (const line of out.split('\n')) {
    const f = line.trim().split(/\s+/)
    if (f.length < 6) continue
    const port = Number(f[4].slice(f[4].lastIndexOf(':') + 1))
    const m = line.match(/users:\(\("([^"]+)",pid=(\d+)/)
    if (m && port) map.set(`${f[0]} ${f[4]}`, { process: m[1], pid: Number(m[2]) })
  }
  return map
}

/**
 * Owners of sockets held by other users' processes, which only root can see. Runs `ss` with
 * sudo (password prompt in the app) and matches its lines back by protocol and local address.
 */
export async function resolveAllOwners(sockets: ListenSocket[]): Promise<ListenSocket[]> {
  const r = await runElevated(['ss', '-tulpnH'])
  if (r.code !== 0) throw new Error(`ss failed (exit ${r.code}): ${r.out.slice(-300)}`)
  const map = parseSsProcesses(r.out)
  logger.d('netinfo', `ss reported ${map.size} sockets with processes`)
  return sockets.map((s) => {
    if (s.pid) return s
    const proto = s.proto.startsWith('tcp') ? 'tcp' : 'udp'
    const addr = s.proto.endsWith('6') ? `[${s.address}]` : s.address
    const hit =
      map.get(`${proto} ${addr}:${s.port}`) ??
      [...map].find(
        ([k]) =>
          k.startsWith(`${proto} `) && k.replace(/%[^:\]]+/, '').endsWith(`${addr}:${s.port}`)
      )?.[1]
    return hit ? { ...s, ...hit } : s
  })
}
