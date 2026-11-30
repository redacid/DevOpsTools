import { Resolver } from 'dns/promises'
import { isIP } from 'net'
import { domainToASCII } from 'url'
import type { DnsAnswer, DnsType } from '../shared/types'
import { logger } from './logger'

type Rec = DnsAnswer['records']

/** One query; records are formatted the way dig prints them. */
async function query(r: Resolver, name: string, type: DnsType): Promise<Rec> {
  switch (type) {
    case 'A':
      return (await r.resolve4(name, { ttl: true })).map((a) => ({ value: a.address, ttl: a.ttl }))
    case 'AAAA':
      return (await r.resolve6(name, { ttl: true })).map((a) => ({ value: a.address, ttl: a.ttl }))
    case 'CNAME':
      return (await r.resolveCname(name)).map((value) => ({ value }))
    case 'MX':
      return (await r.resolveMx(name))
        .sort((a, b) => a.priority - b.priority)
        .map((m) => ({ value: `${m.priority} ${m.exchange}` }))
    case 'TXT':
      return (await r.resolveTxt(name)).map((chunks) => ({ value: chunks.join('') }))
    case 'NS':
      return (await r.resolveNs(name)).sort().map((value) => ({ value }))
    case 'SOA': {
      const s = await r.resolveSoa(name)
      return [
        {
          value: `${s.nsname} ${s.hostmaster} ${s.serial} ${s.refresh} ${s.retry} ${s.expire} ${s.minttl}`
        }
      ]
    }
    case 'CAA':
      return (await r.resolveCaa(name)).map((c) => {
        const [tag, v] = Object.entries(c).find(([k]) => k !== 'critical' && k !== 'type') ?? [
          '',
          ''
        ]
        return { value: `${c.critical} ${tag} "${String(v)}"` }
      })
    case 'SRV':
      return (await r.resolveSrv(name)).map((s) => ({
        value: `${s.priority} ${s.weight} ${s.port} ${s.name}`
      }))
    case 'PTR':
      return (isIP(name) ? await r.reverse(name) : await r.resolvePtr(name)).map((value) => ({
        value
      }))
  }
}

/** Domain to ASCII (IDN), IPs as is. */
function normalize(input: string): string {
  const q = input.trim().replace(/\.$/, '')
  if (isIP(q)) return q
  const ascii = domainToASCII(q.toLowerCase())
  if (!ascii) throw new Error(`"${input}" is not a domain name`)
  return ascii
}

/**
 * Looks up each type in parallel. `server` is an IP (optionally :port); empty uses the system
 * resolver configuration.
 */
export async function lookup(
  input: string,
  types: DnsType[],
  server?: string
): Promise<DnsAnswer[]> {
  const name = normalize(input)
  const r = new Resolver({ timeout: 4000, tries: 2 })
  if (server?.trim()) r.setServers([server.trim()])
  logger.d('dns', `${name} ${types.join(',')} @${server || 'system'}`)
  return Promise.all(
    types.map(async (type): Promise<DnsAnswer> => {
      const start = performance.now()
      const ms = (): number => Math.round(performance.now() - start)
      try {
        const records = await query(r, name, type)
        return { type, status: records.length ? 'ok' : 'empty', records, ms: ms() }
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code
        if (code === 'ENODATA') return { type, status: 'empty', records: [], ms: ms() }
        if (code === 'ENOTFOUND') return { type, status: 'nxdomain', records: [], ms: ms() }
        return {
          type,
          status: 'error',
          records: [],
          error: code ?? (err as Error).message,
          ms: ms()
        }
      }
    })
  )
}
