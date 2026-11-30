import { request as httpRequest, type IncomingMessage } from 'http'
import { request as httpsRequest } from 'https'
import type { TLSSocket } from 'tls'
import { createBrotliDecompress, createGunzip, createInflate } from 'zlib'
import type { HttpHop, HttpRequestSpec, HttpResult } from '../shared/types'
import { logger } from './logger'

const MAX_REDIRECTS = 10
const MAX_BODY = 2 * 1024 * 1024

export function parseHeaders(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const line of text.split('\n')) {
    const l = line.trim()
    if (!l || l.startsWith('#')) continue
    const i = l.indexOf(':')
    if (i <= 0) throw new Error(`Header line without a colon: "${l}"`)
    out[l.slice(0, i).trim()] = l.slice(i + 1).trim()
  }
  return out
}

function decode(res: IncomingMessage): NodeJS.ReadableStream {
  switch ((res.headers['content-encoding'] ?? '').toLowerCase()) {
    case 'gzip':
      return res.pipe(createGunzip())
    case 'deflate':
      return res.pipe(createInflate())
    case 'br':
      return res.pipe(createBrotliDecompress())
    default:
      return res
  }
}

const elapsed = (start: number): number => Math.round((performance.now() - start) * 10) / 10

/** One request on a fresh connection, so every phase is measured. */
function hop(
  url: URL,
  spec: HttpRequestSpec,
  headers: Record<string, string>,
  method: string,
  body: string | undefined
): Promise<{ hop: HttpHop; res: IncomingMessage }> {
  return new Promise((resolve, reject) => {
    const start = performance.now()
    const t = { dns: 0, connect: 0, tls: 0, ttfb: 0, total: 0 }
    const req = (url.protocol === 'https:' ? httpsRequest : httpRequest)(url, {
      method,
      headers,
      agent: false,
      rejectUnauthorized: !spec.insecure,
      timeout: spec.timeoutMs
    })
    req.on('socket', (s) => {
      s.once('lookup', () => (t.dns = elapsed(start)))
      s.once('connect', () => (t.connect = elapsed(start)))
      s.once('secureConnect', () => (t.tls = elapsed(start)))
    })
    req.on('timeout', () => req.destroy(new Error(`Timed out after ${spec.timeoutMs} ms`)))
    req.on('error', reject)
    req.on('response', (res) => {
      t.ttfb = elapsed(start)
      const sock = res.socket as TLSSocket
      let tls: HttpHop['tls']
      if (url.protocol === 'https:' && typeof sock.getPeerCertificate === 'function') {
        const cert = sock.getPeerCertificate()
        const cipher = sock.getCipher()
        tls = {
          protocol: sock.getProtocol() ?? '',
          cipher: cipher?.standardName || cipher?.name || '',
          subject: String(cert?.subject?.CN ?? ''),
          issuer: String(cert?.issuer?.CN ?? cert?.issuer?.O ?? ''),
          validTo: cert?.valid_to ? Date.parse(cert.valid_to) : 0,
          authorized: sock.authorized,
          error: sock.authorizationError ? String(sock.authorizationError) : undefined
        }
      }
      const raw = res.rawHeaders
      const pairs: [string, string][] = []
      for (let i = 0; i < raw.length; i += 2) pairs.push([raw[i], raw[i + 1]])
      resolve({
        res,
        hop: {
          url: url.toString(),
          status: res.statusCode ?? 0,
          statusText: res.statusMessage ?? '',
          httpVersion: res.httpVersion,
          remoteAddress: `${res.socket.remoteAddress ?? ''}:${res.socket.remotePort ?? ''}`,
          headers: pairs,
          timings: t,
          tls
        }
      })
      // total is set when the body has been read
      res.once('end', () => (t.total = elapsed(start)))
    })
    if (body) req.write(body)
    req.end()
  })
}

async function readBody(
  res: IncomingMessage
): Promise<{ buf: Buffer; size: number; truncated: boolean }> {
  const chunks: Buffer[] = []
  let size = 0
  let truncated = false
  const stream = decode(res)
  await new Promise<void>((resolve, reject) => {
    stream.on('data', (c: Buffer) => {
      size += c.length
      if (size <= MAX_BODY) chunks.push(c)
      else truncated = true
    })
    stream.on('end', resolve)
    stream.on('error', reject)
    res.on('error', reject)
  })
  return { buf: Buffer.concat(chunks), size, truncated }
}

/** Sends the request, following redirects hop by hop when asked, with per-phase timings. */
export async function sendHttp(spec: HttpRequestSpec): Promise<HttpResult> {
  let url: URL
  try {
    url = new URL(
      /^[a-z][\w+.-]*:\/\//i.test(spec.url.trim()) ? spec.url.trim() : `https://${spec.url.trim()}`
    )
  } catch {
    throw new Error(`Not a URL: ${spec.url}`)
  }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only http and https URLs')
  const headers = { 'User-Agent': 'DevOpsTools', Accept: '*/*', ...parseHeaders(spec.headers) }
  let method = spec.method.toUpperCase()
  let body: string | undefined =
    spec.body && !['GET', 'HEAD'].includes(method) ? spec.body : undefined
  const hops: HttpHop[] = []
  for (;;) {
    logger.d('http', `${method} ${url}`)
    const { hop: h, res } = await hop(url, spec, headers, method, body)
    const location = res.headers.location
    const redirect = spec.followRedirects && h.status >= 300 && h.status < 400 && location
    if (redirect && hops.length < MAX_REDIRECTS) {
      res.resume()
      await new Promise((r) => res.once('end', r))
      hops.push(h)
      url = new URL(location, url)
      // 303, and 301/302 after POST as browsers do, continue as GET without a body.
      if (h.status === 303 || ((h.status === 301 || h.status === 302) && method === 'POST')) {
        method = 'GET'
        body = undefined
      }
      continue
    }
    const { buf, size, truncated } =
      method === 'HEAD' ? { buf: Buffer.alloc(0), size: 0, truncated: false } : await readBody(res)
    if (method === 'HEAD') res.resume()
    hops.push(h)
    const text = buf.toString('utf8')
    const binary =
      text.includes('�') &&
      !/^text\/|json|xml|javascript/.test(String(res.headers['content-type'] ?? ''))
    return {
      hops,
      body: binary ? buf.toString('base64') : text,
      bodyBase64: binary,
      size,
      truncated,
      contentType: String(res.headers['content-type'] ?? '')
    }
  }
}

/** The same request as a curl command, for sharing or scripting. */
export function toCurl(spec: HttpRequestSpec): string {
  const q = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`
  const parts = ['curl', '-sS']
  if (spec.method.toUpperCase() !== 'GET') parts.push('-X', spec.method.toUpperCase())
  if (spec.followRedirects) parts.push('-L')
  if (spec.insecure) parts.push('-k')
  for (const [k, v] of Object.entries(parseHeaders(spec.headers))) parts.push('-H', q(`${k}: ${v}`))
  if (spec.body && !['GET', 'HEAD'].includes(spec.method.toUpperCase()))
    parts.push('--data-raw', q(spec.body))
  parts.push(q(spec.url))
  return parts.join(' ')
}
