import { createServer, type Server } from 'http'
import type { AddressInfo } from 'net'
import { gzipSync } from 'zlib'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { HttpRequestSpec } from '../shared/types'

vi.mock('./logger', () => ({ logger: { d: vi.fn(), i: vi.fn(), w: vi.fn(), e: vi.fn() } }))
const { parseHeaders, sendHttp, toCurl } = await import('./http')

let server: Server
let base = ''
beforeAll(async () => {
  server = createServer((req, res) => {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', () => {
      if (req.url === '/a') return res.writeHead(301, { Location: '/b' }).end()
      if (req.url === '/b') return res.writeHead(302, { Location: '/json' }).end()
      if (req.url === '/form') return res.writeHead(303, { Location: '/echo' }).end()
      if (req.url === '/json') {
        return res
          .writeHead(200, { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' })
          .end(gzipSync(JSON.stringify({ ok: true, ua: req.headers['user-agent'] })))
      }
      return res
        .writeHead(200, { 'Content-Type': 'text/plain', 'X-Test': 'yes' })
        .end(`${req.method} ${body} ${req.headers['x-token'] ?? ''}`)
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => server.close())

const spec = (p: Partial<HttpRequestSpec>): HttpRequestSpec => ({
  method: 'GET',
  url: base,
  headers: '',
  body: '',
  followRedirects: true,
  insecure: false,
  timeoutMs: 5000,
  ...p
})

describe('sendHttp', () => {
  it('follows redirects hop by hop and decompresses the body', async () => {
    const r = await sendHttp(spec({ url: `${base}/a` }))
    expect(r.hops.map((h) => h.status)).toEqual([301, 302, 200])
    expect(JSON.parse(r.body)).toEqual({ ok: true, ua: 'DevOpsTools' })
    expect(r.hops[2].timings.ttfb).toBeGreaterThan(0)
    expect(r.hops[2].timings.total).toBeGreaterThanOrEqual(r.hops[2].timings.ttfb)
  })

  it('stops at the first response when not following', async () => {
    const r = await sendHttp(spec({ url: `${base}/a`, followRedirects: false }))
    expect(r.hops).toHaveLength(1)
    expect(r.hops[0].headers).toContainEqual(['Location', '/b'])
  })

  it('sends method, headers and body; 303 continues as GET', async () => {
    const direct = await sendHttp(
      spec({ method: 'POST', url: `${base}/echo`, body: 'x=1', headers: 'X-Token: t1' })
    )
    expect(direct.body).toBe('POST x=1 t1')
    const viaForm = await sendHttp(spec({ method: 'POST', url: `${base}/form`, body: 'x=1' }))
    expect(viaForm.body).toBe('GET  ')
  })

  it('reports connection errors', async () => {
    await expect(sendHttp(spec({ url: 'http://127.0.0.1:1/' }))).rejects.toThrow(/ECONNREFUSED/)
  })
})

describe('helpers', () => {
  it('parses header lines', () => {
    expect(parseHeaders('Accept: text/html\n# comment\n\nAuthorization: Bearer a:b')).toEqual({
      Accept: 'text/html',
      Authorization: 'Bearer a:b'
    })
    expect(() => parseHeaders('nonsense')).toThrow(/colon/)
  })

  it('builds a curl command', () => {
    expect(
      toCurl(
        spec({
          method: 'post',
          url: 'https://x.test/a',
          headers: "X-A: it's",
          body: '{}',
          insecure: true
        })
      )
    ).toBe(`curl -sS -X POST -L -k -H 'X-A: it'\\''s' --data-raw '{}' 'https://x.test/a'`)
  })
})
