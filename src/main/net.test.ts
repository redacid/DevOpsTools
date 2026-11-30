import { execFileSync } from 'child_process'
import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { createServer as createTcpServer, type AddressInfo } from 'net'
import { tmpdir } from 'os'
import { join } from 'path'
import { createServer } from 'tls'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('./logger', () => ({ logger: { d: vi.fn(), i: vi.fn(), w: vi.fn(), e: vi.fn() } }))
const { checkPort, inspectTls, parsePem } = await import('./net')

// Self-signed EC certificate for localhost, made with the openssl CLI.
const dir = mkdtempSync(join(tmpdir(), 'devopstools-net-'))
execFileSync(
  'openssl',
  [
    'req',
    '-x509',
    '-newkey',
    'ec',
    '-pkeyopt',
    'ec_paramgen_curve:P-256',
    '-nodes',
    '-keyout',
    join(dir, 'key.pem'),
    '-out',
    join(dir, 'cert.pem'),
    '-days',
    '30',
    '-subj',
    '/CN=localhost/O=Test Org',
    '-addext',
    'subjectAltName=DNS:localhost,IP:127.0.0.1'
  ],
  { stdio: 'ignore' }
)
const CERT = readFileSync(join(dir, 'cert.pem'), 'utf8')
const KEY = readFileSync(join(dir, 'key.pem'), 'utf8')

let port = 0
const server = createServer({ cert: CERT, key: KEY, ALPNProtocols: ['h2'] }, (s) => s.end())

beforeAll(async () => {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  port = (server.address() as AddressInfo).port
})
afterAll(() => {
  server.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('parsePem', () => {
  it('reads certificate fields', () => {
    const [c] = parsePem(`junk before\n${CERT}`)
    expect(c.subjectCN).toBe('localhost')
    expect(c.subject).toContainEqual(['O', 'Test Org'])
    expect(c.san).toEqual(['localhost', '127.0.0.1'])
    expect(c.key).toBe('EC prime256v1')
    expect(c.selfSigned).toBe(true)
    expect(c.validTo - c.validFrom).toBeCloseTo(30 * 86_400_000, -6)
  })

  it('explains what it cannot read', () => {
    expect(() => parsePem('-----BEGIN CERTIFICATE REQUEST-----')).toThrow(/CSR/)
    expect(() => parsePem('hello')).toThrow(/No PEM/)
  })
})

describe('inspectTls', () => {
  it('returns the session and the untrusted chain', async () => {
    const r = await inspectTls('127.0.0.1', port, 'localhost')
    expect(r.protocol).toMatch(/TLSv1\.[23]/)
    expect(r.alpn).toBe('h2')
    expect(r.authorized).toBe(false)
    expect(r.authorizationError).toMatch(/SELF_SIGNED/)
    expect(r.chain).toHaveLength(1)
    expect(r.chain[0].hostMatches).toBe(true)
  })

  it('flags a host the certificate does not cover', async () => {
    const r = await inspectTls('127.0.0.1', port, 'example.com')
    expect(r.chain[0].hostMatches).toBe(false)
  })
})

describe('checkPort', () => {
  it('connects to an open port and fails on a closed one', async () => {
    expect(await checkPort('127.0.0.1', port)).toBeGreaterThanOrEqual(0)
    const closed = createTcpServer()
    await new Promise<void>((r) => closed.listen(0, '127.0.0.1', r))
    const free = (closed.address() as AddressInfo).port
    closed.close()
    await expect(checkPort('127.0.0.1', free)).rejects.toThrow(/ECONNREFUSED/)
  })
})
