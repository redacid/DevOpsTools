import { isIP, Socket } from 'net'
import { domainToASCII } from 'url'
import { logger } from './logger'

export interface WhoisHop {
  server: string
  response: string
}

const MAX_HOPS = 4
const MAX_BYTES = 1024 * 1024
const TIMEOUT_MS = 15_000

function query(server: string, q: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = new Socket()
    const chunks: Buffer[] = []
    let size = 0
    socket.setTimeout(TIMEOUT_MS, () => socket.destroy(new Error(`${server}: timed out`)))
    socket.on('data', (b: Buffer) => {
      size += b.length
      if (size > MAX_BYTES) socket.destroy(new Error(`${server}: response too large`))
      else chunks.push(b)
    })
    socket.on('error', reject)
    socket.on('close', (hadError) => {
      if (!hadError) resolve(Buffer.concat(chunks).toString('utf8'))
    })
    // write, not end: some servers (IANA) drop half-closed connections without replying.
    socket.connect(43, server, () => socket.write(q + '\r\n'))
  })
}

/** Some servers need a query prefix to return a single exact record. */
function format(server: string, q: string): string {
  if (server === 'whois.verisign-grs.com') return `domain ${q}`
  if (server === 'whois.arin.net') return `n + ${q}`
  if (server === 'whois.denic.de') return `-T dn,ace ${q}`
  return q
}

const HOST = /^[a-z0-9.-]+\.(?:[a-z]{2,}|xn--[a-z0-9-]+)$/i

/** Next server named by this response (IANA "refer", registry → registrar, ARIN → other RIR). */
function referral(response: string): string | undefined {
  const m = response.match(
    /^\s*(?:refer|whois|Registrar WHOIS Server|ReferralServer):\s*(?:whois:\/\/)?([^\s:/]+)/im
  )
  const host = m?.[1]?.toLowerCase()
  return host && HOST.test(host) ? host : undefined
}

/** Normalises user input: IPs as is, domains to punycode. Rejects anything that isn't one. */
function normalize(input: string): string {
  const q = input.trim()
  if (isIP(q)) return q
  const ascii = domainToASCII(q.toLowerCase().replace(/\.$/, ''))
  if (!ascii || !HOST.test(ascii)) throw new Error(`"${input}" is not a domain name or IP address`)
  return ascii
}

/** Starts at IANA and follows referrals down to the most specific server. */
export async function whois(input: string): Promise<WhoisHop[]> {
  const q = normalize(input)
  const hops: WhoisHop[] = []
  const seen = new Set<string>()
  let server: string | undefined = 'whois.iana.org'
  while (server && !seen.has(server) && hops.length < MAX_HOPS) {
    const current: string = server
    seen.add(current)
    logger.d('whois', `${current} <- ${q}`)
    try {
      const response = await query(current, format(current, q))
      hops.push({ server: current, response })
      server = referral(response)
    } catch (err) {
      // Keep what earlier hops returned; a dead registrar server shouldn't hide registry data.
      if (!hops.length) throw err
      hops.push({ server: current, response: `Error: ${(err as Error).message}` })
      break
    }
  }
  return hops
}
