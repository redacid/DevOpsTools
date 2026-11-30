import { X509Certificate } from 'crypto'
import { isIP, Socket } from 'net'
import { connect, type DetailedPeerCertificate } from 'tls'
import type { CertInfo, TlsResult } from '../shared/types'
import { logger } from './logger'

const TIMEOUT_MS = 10_000

/** "CN=a\nO=b" → [["CN","a"],["O","b"]] */
const dn = (s: string): [string, string][] =>
  s
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const i = l.indexOf('=')
      return [l.slice(0, i), l.slice(i + 1)]
    })

const cn = (s: string): string => dn(s).find(([k]) => k === 'CN')?.[1] ?? dn(s)[0]?.[1] ?? ''

export function certInfo(cert: X509Certificate, host?: string): CertInfo {
  const key = cert.publicKey
  const d = key.asymmetricKeyDetails ?? {}
  const keyDesc = [
    key.asymmetricKeyType?.toUpperCase(),
    d.modulusLength ? `${d.modulusLength} bit` : d.namedCurve
  ]
    .filter(Boolean)
    .join(' ')
  return {
    subject: dn(cert.subject),
    issuer: dn(cert.issuer),
    subjectCN: cn(cert.subject),
    issuerCN: cn(cert.issuer),
    san: (cert.subjectAltName ?? '')
      .split(', ')
      .filter(Boolean)
      .map((s) => s.replace(/^(DNS|IP Address):/, '')),
    validFrom: Date.parse(cert.validFrom),
    validTo: Date.parse(cert.validTo),
    serial: cert.serialNumber,
    fingerprint256: cert.fingerprint256,
    key: keyDesc,
    isCA: cert.ca,
    selfSigned: cert.checkIssued(cert) && cert.subject === cert.issuer,
    hostMatches: host ? !!(isIP(host) ? cert.checkIP(host) : cert.checkHost(host)) : undefined,
    pem: cert.toString()
  }
}

/** All certificates in a PEM bundle, in order. */
export function parsePem(text: string): CertInfo[] {
  const blocks = text.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g)
  if (!blocks) {
    if (/BEGIN CERTIFICATE REQUEST/.test(text)) {
      throw new Error('This is a CSR; inspect it with: openssl req -noout -text -in file.csr')
    }
    throw new Error('No PEM certificate found (-----BEGIN CERTIFICATE-----)')
  }
  return blocks.map((b, i) => {
    try {
      return certInfo(new X509Certificate(b))
    } catch (err) {
      throw new Error(`Certificate ${i + 1}: ${(err as Error).message}`, { cause: err })
    }
  })
}

/**
 * Connects with TLS and returns the negotiated session and the certificate chain as sent.
 * Untrusted chains are still returned (rejectUnauthorized: false); `authorized` says whether
 * Node's CA store accepted it.
 */
export function inspectTls(host: string, port: number, servername?: string): Promise<TlsResult> {
  const name = (servername || host).trim()
  return new Promise((resolve, reject) => {
    const socket = connect({
      host: host.trim(),
      port,
      servername: isIP(name) ? undefined : name,
      rejectUnauthorized: false,
      ALPNProtocols: ['h2', 'http/1.1'],
      timeout: TIMEOUT_MS
    })
    socket.once('timeout', () => socket.destroy(new Error(`${host}:${port}: timed out`)))
    socket.once('error', (err) => reject(err))
    socket.once('secureConnect', () => {
      try {
        const chain: CertInfo[] = []
        const seen = new Set<string>()
        let c: DetailedPeerCertificate | undefined = socket.getPeerCertificate(true)
        while (c?.raw && !seen.has(c.fingerprint256)) {
          seen.add(c.fingerprint256)
          chain.push(certInfo(new X509Certificate(c.raw), chain.length ? undefined : name))
          c = c.issuerCertificate
        }
        const cipher = socket.getCipher()
        resolve({
          address: `${socket.remoteAddress}:${socket.remotePort}`,
          protocol: socket.getProtocol() ?? '',
          cipher: cipher.standardName || cipher.name,
          alpn: socket.alpnProtocol || '',
          authorized: socket.authorized,
          authorizationError: socket.authorizationError ? String(socket.authorizationError) : '',
          chain
        })
        logger.d('tls', `${host}:${port} ${socket.getProtocol()} authorized=${socket.authorized}`)
      } catch (err) {
        reject(err)
      } finally {
        socket.end()
      }
    })
  })
}

/** TCP connect check; resolves with the connect time, rejects with the reason. */
export function checkPort(host: string, port: number, timeoutMs = 5000): Promise<number> {
  return new Promise((resolve, reject) => {
    const start = performance.now()
    const socket = new Socket()
    socket.setTimeout(timeoutMs, () => socket.destroy(new Error(`timed out after ${timeoutMs} ms`)))
    socket.once('error', reject)
    socket.connect(port, host.trim(), () => {
      resolve(performance.now() - start)
      socket.destroy()
    })
  })
}
