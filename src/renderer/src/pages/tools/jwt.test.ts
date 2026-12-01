import { describe, expect, it } from 'vitest'
import { decodeJwt, validity, verifyJwt } from './jwt'

const b64url = (b: Uint8Array | string): string =>
  Buffer.from(typeof b === 'string' ? b : b).toString('base64url')

async function sign(
  header: object,
  payload: object,
  alg: AlgorithmIdentifier | RsaPssParams | EcdsaParams,
  key: CryptoKey
): Promise<string> {
  const data = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`
  const sig = new Uint8Array(await crypto.subtle.sign(alg, key, new TextEncoder().encode(data)))
  return `${data}.${b64url(sig)}`
}

const pem = async (key: CryptoKey): Promise<string> =>
  `-----BEGIN PUBLIC KEY-----\n${Buffer.from(await crypto.subtle.exportKey('spki', key)).toString('base64')}\n-----END PUBLIC KEY-----`

const PAYLOAD = { sub: '42', name: 'Test', iat: 1_700_000_000, exp: 1_700_003_600 }

describe('decodeJwt', () => {
  it('decodes header and payload, with or without Bearer', async () => {
    const t = `Bearer ${b64url('{"alg":"none"}')}.${b64url(JSON.stringify(PAYLOAD))}.`
    const d = decodeJwt(t)
    expect(d.header).toEqual({ alg: 'none' })
    expect(d.payload).toEqual(PAYLOAD)
    expect(d.signature).toHaveLength(0)
  })

  it('explains bad tokens', () => {
    expect(() => decodeJwt('abc')).toThrow(/3 parts/)
    expect(() => decodeJwt('a.b.c.d.e')).toThrow(/JWE/)
    expect(() => decodeJwt(`${b64url('nope')}.e30.`)).toThrow(/header is not JSON/)
    expect(() => decodeJwt('e30.W10.')).toThrow(/payload is not a JSON object/)
  })
})

describe('validity', () => {
  it('reports expiry and not-before', () => {
    const p = { nbf: 100, exp: 200 }
    expect(validity(p, 50_000).state).toBe('not-yet')
    expect(validity(p, 150_000)).toEqual({ state: 'valid', expiresIn: 50_000 })
    expect(validity(p, 250_000)).toEqual({ state: 'expired', ago: 50_000 })
    expect(validity({}, 0).state).toBe('no-exp')
  })
})

describe('verifyJwt', () => {
  it('HS256 with a text or base64 secret', async () => {
    const secret = 'my-secret'
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    )
    const jwt = decodeJwt(await sign({ alg: 'HS256' }, PAYLOAD, { name: 'HMAC' }, key))
    expect(await verifyJwt(jwt, { key: secret })).toBe(true)
    expect(await verifyJwt(jwt, { key: 'wrong' })).toBe(false)
    expect(await verifyJwt(jwt, { key: b64url(secret), secretBase64: true })).toBe(true)
  })

  it('RS256 and PS256 with a PEM key', async () => {
    for (const name of ['RSASSA-PKCS1-v1_5', 'RSA-PSS'] as const) {
      const kp = await crypto.subtle.generateKey(
        { name, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
        true,
        ['sign', 'verify']
      )
      const alg = name === 'RSA-PSS' ? 'PS256' : 'RS256'
      const signAlg = name === 'RSA-PSS' ? { name, saltLength: 32 } : { name }
      const jwt = decodeJwt(await sign({ alg }, PAYLOAD, signAlg, kp.privateKey))
      expect(await verifyJwt(jwt, { key: await pem(kp.publicKey) })).toBe(true)
    }
  })

  it('ES256 with a JWKS picked by kid', async () => {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
      'sign',
      'verify'
    ])
    const jwk = await crypto.subtle.exportKey('jwk', kp.publicKey)
    const jwks = JSON.stringify({
      keys: [
        { ...jwk, kid: 'other', x: 'AA' },
        { ...jwk, kid: 'k1', alg: 'ES256', use: 'sig' }
      ]
    })
    const jwt = decodeJwt(
      await sign(
        { alg: 'ES256', kid: 'k1' },
        PAYLOAD,
        { name: 'ECDSA', hash: 'SHA-256' },
        kp.privateKey
      )
    )
    expect(await verifyJwt(jwt, { key: jwks })).toBe(true)
  })

  it('EdDSA', async () => {
    const kp = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, [
      'sign',
      'verify'
    ])) as CryptoKeyPair
    const jwt = decodeJwt(await sign({ alg: 'EdDSA' }, PAYLOAD, { name: 'Ed25519' }, kp.privateKey))
    expect(await verifyJwt(jwt, { key: await pem(kp.publicKey) })).toBe(true)
  })

  it('refuses alg none and explains key format mistakes', async () => {
    const none = decodeJwt(`${b64url('{"alg":"none"}')}.e30.`)
    await expect(verifyJwt(none, { key: 'x' })).rejects.toThrow(/none/)
    const rs = decodeJwt(`${b64url('{"alg":"RS256"}')}.e30.AA`)
    await expect(verifyJwt(rs, { key: '-----BEGIN CERTIFICATE-----' })).rejects.toThrow(
      /x509 -pubkey/
    )
  })
})

import { ALGORITHMS, generateKeyPair, hmacKeyBytes, signJwt } from './jwt'

describe('signJwt', () => {
  const payload = { sub: '42', name: 'Ім’я', iat: 1_700_000_000 }

  it.each(ALGORITHMS.filter((a) => !a.startsWith('HS')))(
    '%s with a generated key pair verifies',
    async (alg) => {
      const { privatePem, publicPem } = await generateKeyPair(alg)
      expect(privatePem).toMatch(/^-----BEGIN PRIVATE KEY-----\n/)
      const token = await signJwt({ alg, typ: 'JWT' }, payload, { key: privatePem })
      const jwt = decodeJwt(token)
      expect(jwt.header).toEqual({ alg, typ: 'JWT' })
      expect(jwt.payload).toEqual(payload)
      expect(await verifyJwt(jwt, { key: publicPem })).toBe(true)
    },
    20_000
  )

  it('HS256 matches a known token', async () => {
    // Same header/payload/secret as jwt.io's default example.
    const token = await signJwt(
      { alg: 'HS256', typ: 'JWT' },
      { sub: '1234567890', name: 'John Doe', iat: 1516239022 },
      { key: 'your-256-bit-secret' }
    )
    expect(token).toBe(
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c'
    )
    expect(await verifyJwt(decodeJwt(token), { key: 'your-256-bit-secret' })).toBe(true)
  })

  it('signs with a private JWK and rejects public or legacy keys', async () => {
    const kp = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
      'sign',
      'verify'
    ])) as CryptoKeyPair
    const jwk = JSON.stringify(await crypto.subtle.exportKey('jwk', kp.privateKey))
    const token = await signJwt({ alg: 'ES256' }, {}, { key: jwk })
    const pubJwk = JSON.stringify(await crypto.subtle.exportKey('jwk', kp.publicKey))
    expect(await verifyJwt(decodeJwt(token), { key: pubJwk })).toBe(true)
    await expect(signJwt({ alg: 'ES256' }, {}, { key: pubJwk })).rejects.toThrow(/no "d"/)
    await expect(
      signJwt({ alg: 'RS256' }, {}, { key: '-----BEGIN RSA PRIVATE KEY-----' })
    ).rejects.toThrow(/PKCS#8/)
    await expect(signJwt({ alg: 'none' }, {}, { key: 'x' })).rejects.toThrow(/unsigned/)
  })

  it('measures HMAC secrets', () => {
    expect(hmacKeyBytes({ key: 'abc' })).toBe(3)
    expect(hmacKeyBytes({ key: 'AAAA', secretBase64: true })).toBe(3)
  })
})
