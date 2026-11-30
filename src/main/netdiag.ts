import { execFileSync } from 'child_process'
import { BrowserWindow } from 'electron'
import type { DiagEvent, PingReply, TraceHop } from '../shared/types'
import { logger } from './logger'
import { run } from './run'
import { commandExists } from './sysinfo'

// Hostnames and IPs only: these go on a command line (no shell, but no options either).
const HOST = /^[a-zA-Z0-9][a-zA-Z0-9.:-]{0,253}$/

/** "64 bytes from 1.1.1.1: icmp_seq=3 ttl=57 time=9.81 ms" (also the seq-only timeout lines of -O). */
export function parsePingLine(line: string): PingReply | undefined {
  const ok = line.match(/from (\S+?):? .*icmp_seq=(\d+)(?: ttl=(\d+))? time=([\d.]+) ms/)
  if (ok)
    return {
      seq: Number(ok[2]),
      ttl: ok[3] ? Number(ok[3]) : undefined,
      rtt: Number(ok[4]),
      from: ok[1]
    }
  const lost = line.match(/no answer yet for icmp_seq=(\d+)/)
  if (lost) return { seq: Number(lost[1]) }
  return undefined
}

/**
 * A traceroute hop line, either flavour: Linux traceroute -n (" 3  10.0.0.1  2.058 ms  1.9 ms *")
 * or GNU inetutils ("  3   10.0.0.1  2.058ms  1.9ms *").
 */
export function parseTraceLine(line: string): TraceHop | undefined {
  const m = line.match(/^\s*(\d+)\s+(.*)$/)
  if (!m) return undefined
  const hosts: string[] = []
  const rtts: (number | undefined)[] = []
  const tokens = m[2].split(/\s+/)
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    if (t === '*') rtts.push(undefined)
    else if (tokens[i + 1] === 'ms' && /^[\d.]+$/.test(t)) {
      rtts.push(Number(t))
      i++
    } else if (/^[\d.]+ms$/.test(t)) {
      rtts.push(Number(t.slice(0, -2))) // GNU inetutils: "0.732ms"
    } else if (/^[\d.:a-f]+$/i.test(t) && !hosts.includes(t)) hosts.push(t)
  }
  return { hop: Number(m[1]), hosts, rtts }
}

let gnu: boolean | undefined
function inetutils(): boolean {
  if (gnu === undefined) {
    try {
      gnu = /inetutils/i.test(
        execFileSync('traceroute', ['--version'], { encoding: 'utf8', timeout: 3000 })
      )
    } catch {
      gnu = false
    }
  }
  return gnu
}

const running = new Map<number, AbortController>()
let nextId = 1

function send(e: DiagEvent): void {
  BrowserWindow.getAllWindows().forEach((w) => w.webContents.send('diag:event', e))
}

function start(cmd: string, args: string[], onLine: (id: number, line: string) => void): number {
  const id = nextId++
  const ctl = new AbortController()
  running.set(id, ctl)
  logger.d('diag', `${cmd} ${args.join(' ')}`)
  // C locale: decimal points, not commas, in the timings.
  run(cmd, args, { signal: ctl.signal, env: { LC_ALL: 'C' }, onLine: (l) => onLine(id, l) }).then(
    (r) => {
      running.delete(id)
      const aborted = ctl.signal.aborted
      send({
        id,
        kind: 'done',
        code: aborted ? 0 : r.code,
        error: !aborted && r.code !== 0 && r.code !== 1 ? r.out.split('\n').at(-1) : undefined
      })
    }
  )
  return id
}

export function startPing(host: string, count: number, intervalS: number): number {
  if (!HOST.test(host)) throw new Error(`"${host}" is not a host name or IP address`)
  const n = Math.min(1000, Math.max(1, Math.round(count)))
  // -O reports each missing reply as it happens instead of only in the summary.
  return start(
    'ping',
    ['-n', '-O', '-c', String(n), '-i', String(Math.max(0.2, intervalS)), host],
    (id, line) => {
      const reply = parsePingLine(line)
      send(reply ? { id, kind: 'ping', reply } : { id, kind: 'line', line })
    }
  )
}

export function startTrace(host: string, maxHops: number): number {
  if (!HOST.test(host)) throw new Error(`"${host}" is not a host name or IP address`)
  if (!commandExists('traceroute')) {
    throw new Error(
      'traceroute is not installed (sudo apt install traceroute / dnf install traceroute)'
    )
  }
  const m = String(Math.min(64, Math.max(1, Math.round(maxHops))))
  // GNU inetutils traceroute has no -n (it doesn't resolve names by default).
  const args = inetutils()
    ? ['-q', '3', '-w', '2', '-m', m, host]
    : ['-n', '-q', '3', '-w', '2', '-m', m, host]
  return start('traceroute', args, (id, line) => {
    const hop = parseTraceLine(line)
    send(hop ? { id, kind: 'trace', hop } : { id, kind: 'line', line })
  })
}

export function stopDiag(id: number): void {
  running.get(id)?.abort()
}
