export const toIp = (n: number): string => [24, 16, 8, 0].map((s) => (n >>> s) & 255).join('.')

export function parseIp(ip: string): number {
  const parts = ip.trim().split('.')
  if (parts.length !== 4) throw new Error('IP address must have 4 octets')
  return (
    parts.reduce((acc, p) => {
      if (!/^\d{1,3}$/.test(p) || Number(p) > 255) throw new Error(`Invalid octet: "${p}"`)
      return acc * 256 + Number(p)
    }, 0) >>> 0
  )
}

/** Accepts a prefix length ("24", "/24") or a dotted mask ("255.255.255.0"). */
export function parsePrefix(mask: string): number {
  const m = mask.trim().replace(/^\//, '')
  if (/^\d{1,2}$/.test(m)) {
    const n = Number(m)
    if (n > 32) throw new Error('Prefix must be 0–32')
    return n
  }
  const bits = parseIp(m)
  const prefix = 32 - Math.log2((~bits >>> 0) + 1)
  if (!Number.isInteger(prefix)) throw new Error('Mask bits must be contiguous')
  return prefix
}

export type Subnet = {
  ip: number
  prefix: number
  mask: number
  network: number
  broadcast: number
}

export function calculateSubnet(
  ipInput: string,
  maskInput: string
): { rows: [string, string][]; subnet: Subnet } {
  // "10.0.0.1/24" in the IP field overrides the mask field.
  const [ipPart, inlinePrefix] = ipInput.split('/')
  const ip = parseIp(ipPart)
  const prefix = parsePrefix(inlinePrefix ?? maskInput)
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0
  const network = (ip & mask) >>> 0
  const broadcast = (network | ~mask) >>> 0
  const size = 2 ** (32 - prefix)
  // /31 point-to-point links (RFC 3021) and /32 single hosts have no network/broadcast reservation.
  const [first, last, hosts] =
    prefix >= 31 ? [network, broadcast, size] : [network + 1, broadcast - 1, size - 2]
  const rows: [string, string][] = [
    ['CIDR', `${toIp(network)}/${prefix}`],
    ['Network', toIp(network)],
    ['Broadcast', prefix >= 31 ? '—' : toIp(broadcast)],
    ['First host', toIp(first)],
    ['Last host', toIp(last)],
    ['Usable hosts', hosts.toLocaleString('en-US')],
    ['Total addresses', size.toLocaleString('en-US')],
    ['Mask', toIp(mask)],
    ['Wildcard', toIp(~mask >>> 0)],
    [
      'Binary mask',
      toIp(mask)
        .split('.')
        .map((o) => Number(o).toString(2).padStart(8, '0'))
        .join('.')
    ]
  ]
  return { rows, subnet: { ip, prefix, mask, network, broadcast } }
}

export interface Block {
  network: number
  prefix: number
}

const size = (prefix: number): number => 2 ** (32 - prefix)
export const blockEnd = (b: Block): number => b.network + size(b.prefix) - 1
export const cidr = (b: Block): string => `${toIp(b.network)}/${b.prefix}`

/** "10.0.0.0/16" → aligned block; host bits must be zero. */
export function parseCidr(text: string): Block {
  const [ip, p] = text.trim().split('/')
  if (p === undefined) throw new Error(`"${text.trim()}" needs a prefix, e.g. /24`)
  const prefix = parsePrefix(p)
  const addr = parseIp(ip)
  const network = prefix === 0 ? 0 : (addr & ((0xffffffff << (32 - prefix)) >>> 0)) >>> 0
  if (network !== addr)
    throw new Error(`${text.trim()} has host bits set; the network is ${toIp(network)}/${prefix}`)
  return { network, prefix }
}

/** Smallest prefix whose subnet has room for `hosts` usable addresses (network/broadcast reserved). */
export function prefixForHosts(hosts: number): number {
  if (!Number.isInteger(hosts) || hosts < 1)
    throw new Error('Host count must be a whole number ≥ 1')
  // As VLSM calculators do: 1 host gets a /32, 2 hosts a /30 (not the /31 point-to-point case).
  if (hosts === 1) return 32
  for (let p = 30; p >= 0; p--) {
    if (size(p) - 2 >= hosts) return p
  }
  throw new Error('Too many hosts for IPv4')
}

export interface Allocation extends Block {
  name: string
  hosts: number
}

/**
 * VLSM: places the requested subnets inside `base`, largest first, each at the lowest aligned
 * free address. Throws when they don't fit.
 */
export function allocate(base: Block, wanted: { name: string; hosts: number }[]): Allocation[] {
  const order = wanted
    .map((w, i) => ({ ...w, i, prefix: prefixForHosts(w.hosts) }))
    .sort((a, b) => a.prefix - b.prefix || a.i - b.i)
  const out: (Allocation & { i: number })[] = []
  let next = base.network
  const end = blockEnd(base)
  for (const w of order) {
    if (w.prefix < base.prefix)
      throw new Error(`${w.name} (${w.hosts} hosts, /${w.prefix}) is larger than ${cidr(base)}`)
    const s = size(w.prefix)
    const start = Math.ceil(next / s) * s
    if (start + s - 1 > end) {
      const used = out.reduce((n, a) => n + size(a.prefix), 0)
      throw new Error(
        `${w.name} (/${w.prefix}) does not fit: ${used} of ${size(base.prefix)} addresses already used`
      )
    }
    out.push({ name: w.name, hosts: w.hosts, network: start, prefix: w.prefix, i: w.i })
    next = start + s
  }
  return out
    .sort((a, b) => a.network - b.network)
    .map((a) => ({ name: a.name, hosts: a.hosts, network: a.network, prefix: a.prefix }))
}

/** `base` split into 2^bits equal subnets. */
export function splitEqual(base: Block, count: number): Block[] {
  const bits = Math.ceil(Math.log2(Math.max(1, count)))
  const prefix = base.prefix + bits
  if (prefix > 32) throw new Error(`${cidr(base)} can't be split into ${count} subnets`)
  return Array.from({ length: 2 ** bits }, (_, i) => ({
    network: base.network + i * size(prefix),
    prefix
  }))
}

export interface Overlap {
  a: string
  b: string
  /** same block twice, or a contains b */
  kind: 'same' | 'contains'
}

/** Pairs of CIDRs that intersect. Aligned blocks either nest or don't touch. */
export function findOverlaps(list: string[]): {
  blocks: { text: string; block: Block }[]
  overlaps: Overlap[]
} {
  const blocks = list
    .map((l) => l.replace(/#.*/, '').trim())
    .filter(Boolean)
    .map((text) => ({ text, block: parseCidr(text) }))
  const overlaps: Overlap[] = []
  for (let i = 0; i < blocks.length; i++) {
    for (let j = i + 1; j < blocks.length; j++) {
      const [x, y] = [blocks[i].block, blocks[j].block]
      if (blockEnd(x) < y.network || blockEnd(y) < x.network) continue
      if (x.network === y.network && x.prefix === y.prefix) {
        overlaps.push({ a: blocks[i].text, b: blocks[j].text, kind: 'same' })
      } else {
        const [outer, inner] =
          x.prefix <= y.prefix ? [blocks[i], blocks[j]] : [blocks[j], blocks[i]]
        overlaps.push({ a: outer.text, b: inner.text, kind: 'contains' })
      }
    }
  }
  return { blocks, overlaps }
}
