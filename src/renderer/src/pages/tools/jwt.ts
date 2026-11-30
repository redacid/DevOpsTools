export interface DecodedJwt {
  header: Record<string, unknown>
  payload: Record<string, unknown>
  /** Raw base64url parts as in the token. */
  parts: [string, string, string]
  signature: Uint8Array<ArrayBuffer>
}

export function base64UrlToBytes(s: string): Uint8Array<ArrayBuffer> {
  if (/[^A-Za-z0-9_\-=]/.test(s)) throw new Error('Not base64url')
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')
  if (b64.length % 4 === 1) throw new Error('Invalid base64url length')
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0))
}

function decodeJson(part: string, name: string): Record<string, unknown> {
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(base64UrlToBytes(part))
  } catch {
    throw new Error(`The ${name} is not valid base64url`)
  }
  let v: unknown
  try {
    v = JSON.parse(text)
  } catch {
    throw new Error(`The ${name} is not JSON: ${text.slice(0, 60)}`)
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) {
    throw new Error(`The ${name} is not a JSON object`)
  }
  return v as Record<string, unknown>
}

/** Accepts a bare token or one pasted with a "Bearer " prefix. */
export function decodeJwt(input: string): DecodedJwt {
  const token = input.trim().replace(/^Bearer\s+/i, '')
  const parts = token.split('.')
  if (parts.length === 5)
    throw new Error('This is an encrypted JWE (5 parts); only JWS can be read')
  if (parts.length !== 3)
    throw new Error(`A JWT has 3 parts separated by dots, this has ${parts.length}`)
  const [h, p, s] = parts as [string, string, string]
  return {
    header: decodeJson(h, 'header'),
    payload: decodeJson(p, 'payload'),
    parts: [h, p, s],
    signature: s ? base64UrlToBytes(s) : new Uint8Array()
  }
}

/** Registered and common claims, with what they mean. */
export const CLAIMS: Record<string, string> = {
  iss: 'Issuer',
  sub: 'Subject',
  aud: 'Audience',
  exp: 'Expires at',
  nbf: 'Not before',
  iat: 'Issued at',
  jti: 'Token ID',
  auth_time: 'Authenticated at',
  azp: 'Authorized party',
  scope: 'Scopes',
  scp: 'Scopes',
  client_id: 'Client ID',
  sid: 'Session ID',
  nonce: 'Nonce',
  email: 'Email',
  name: 'Name',
  preferred_username: 'Username',
  roles: 'Roles',
  groups: 'Groups',
  tid: 'Tenant ID',
  oid: 'Object ID',
  kid: 'Key ID',
  alg: 'Algorithm',
  typ: 'Type'
}

/** Claims holding NumericDate (seconds since the epoch). */
export const TIME_CLAIMS = ['iat', 'nbf', 'exp', 'auth_time']

export type Validity =
  | { state: 'valid'; expiresIn?: number }
  | { state: 'expired'; ago: number }
  | { state: 'not-yet'; startsIn: number }
  | { state: 'no-exp' }

export function validity(payload: Record<string, unknown>, now: number): Validity {
  const exp = typeof payload.exp === 'number' ? payload.exp * 1000 : undefined
  const nbf = typeof payload.nbf === 'number' ? payload.nbf * 1000 : undefined
  if (nbf !== undefined && now < nbf) return { state: 'not-yet', startsIn: nbf - now }
  if (exp === undefined) return { state: 'no-exp' }
  if (now >= exp) return { state: 'expired', ago: now - exp }
  return { state: 'valid', expiresIn: exp - now }
}

const HASH: Record<string, string> = { '256': 'SHA-256', '384': 'SHA-384', '512': 'SHA-512' }
const CURVE: Record<string, string> = { ES256: 'P-256', ES384: 'P-384', ES512: 'P-521' }

/** WebCrypto parameters for a JWS alg. */
function algorithm(alg: string): {
  importAlg: AlgorithmIdentifier | RsaHashedImportParams | EcKeyImportParams | HmacImportParams
  verifyAlg: AlgorithmIdentifier | RsaPssParams | EcdsaParams
} {
  const bits = alg.slice(2)
  const hash = HASH[bits]
  if (alg.startsWith('HS') && hash) {
    return { importAlg: { name: 'HMAC', hash }, verifyAlg: { name: 'HMAC' } }
  }
  if (alg.startsWith('RS') && hash) {
    return {
      importAlg: { name: 'RSASSA-PKCS1-v1_5', hash },
      verifyAlg: { name: 'RSASSA-PKCS1-v1_5' }
    }
  }
  if (alg.startsWith('PS') && hash) {
    return {
      importAlg: { name: 'RSA-PSS', hash },
      verifyAlg: { name: 'RSA-PSS', saltLength: Number(bits) / 8 }
    }
  }
  if (CURVE[alg]) {
    return {
      importAlg: { name: 'ECDSA', namedCurve: CURVE[alg] },
      verifyAlg: { name: 'ECDSA', hash: HASH[bits] }
    }
  }
  if (alg === 'EdDSA' || alg === 'Ed25519') {
    return { importAlg: { name: 'Ed25519' }, verifyAlg: { name: 'Ed25519' } }
  }
  throw new Error(alg === 'none' ? 'Unsigned token (alg "none")' : `Unsupported algorithm ${alg}`)
}

export const isHmac = (alg: unknown): boolean => typeof alg === 'string' && alg.startsWith('HS')

const pemBody = (pem: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), (c) =>
    c.charCodeAt(0)
  )

/** Public key from a PEM (SPKI) or a JWK / JWKS (picked by kid). */
async function importPublicKey(text: string, alg: string, kid: unknown): Promise<CryptoKey> {
  const { importAlg } = algorithm(alg)
  const t = text.trim()
  if (t.startsWith('{')) {
    let jwk = JSON.parse(t) as JsonWebKey & { keys?: (JsonWebKey & { kid?: string })[] }
    if (jwk.keys) {
      const found =
        jwk.keys.find((k) => k.kid === kid) ?? (jwk.keys.length === 1 ? jwk.keys[0] : undefined)
      if (!found) throw new Error(`No key with kid "${String(kid)}" in the JWKS`)
      jwk = found
    }
    // Drop fields WebCrypto is strict about; alg is checked against the token separately.
    const rest: JsonWebKey & { use?: string } = { ...jwk }
    delete rest.alg
    delete rest.key_ops
    delete rest.use
    return crypto.subtle.importKey('jwk', rest, importAlg, false, ['verify'])
  }
  if (/BEGIN RSA PUBLIC KEY/.test(t)) {
    throw new Error('PKCS#1 "RSA PUBLIC KEY": convert with openssl rsa -RSAPublicKey_in -pubout')
  }
  if (/BEGIN CERTIFICATE/.test(t)) {
    throw new Error('Paste the public key, not the certificate: openssl x509 -pubkey -noout')
  }
  if (!/BEGIN PUBLIC KEY/.test(t)) throw new Error('Expected a PEM public key or a JWK')
  return crypto.subtle.importKey('spki', pemBody(t), importAlg, false, ['verify'])
}

export interface VerifyKey {
  /** HMAC secret, or public key (PEM / JWK / JWKS) for asymmetric algorithms. */
  key: string
  /** HMAC secret given as base64 / base64url instead of text. */
  secretBase64?: boolean
}

/** Checks the signature with WebCrypto. Resolves false on mismatch, throws on unusable input. */
export async function verifyJwt(jwt: DecodedJwt, k: VerifyKey): Promise<boolean> {
  const alg = String(jwt.header.alg ?? '')
  const { importAlg, verifyAlg } = algorithm(alg)
  const data = new TextEncoder().encode(`${jwt.parts[0]}.${jwt.parts[1]}`)
  let key: CryptoKey
  if (isHmac(alg)) {
    const raw = k.secretBase64 ? base64UrlToBytes(k.key.trim()) : new TextEncoder().encode(k.key)
    key = await crypto.subtle.importKey('raw', raw, importAlg, false, ['verify'])
  } else {
    key = await importPublicKey(k.key, alg, jwt.header.kid)
  }
  return crypto.subtle.verify(verifyAlg, key, jwt.signature, data)
}
