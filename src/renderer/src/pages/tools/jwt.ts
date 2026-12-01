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

/** How a claim's value is edited: date picker, text, list, switch or raw JSON. */
export type ClaimType = 'time' | 'string' | 'list' | 'audience' | 'bool' | 'json'

export interface ClaimInfo {
  label: string
  /** What the claim means and how it is used */
  help: string
  type: ClaimType
  /** Where it is defined */
  spec: string
}

/** Registered (RFC 7519), OpenID Connect and common provider claims. */
export const CLAIM_INFO: Record<string, ClaimInfo> = {
  iss: {
    label: 'Issuer',
    type: 'string',
    spec: 'RFC 7519',
    help: 'Who issued the token, usually the URL of the identity provider. Receivers accept tokens only from issuers they trust.'
  },
  sub: {
    label: 'Subject',
    type: 'string',
    spec: 'RFC 7519',
    help: 'Whom the token is about: a stable user or service ID, unique within the issuer.'
  },
  aud: {
    label: 'Audience',
    type: 'audience',
    spec: 'RFC 7519',
    help: 'Who the token is for (API or client IDs). A service must reject tokens whose audience is not itself. One value or a list.'
  },
  exp: {
    label: 'Expires at',
    type: 'time',
    spec: 'RFC 7519',
    help: 'Expiration time: the token must be rejected at or after this moment. Seconds since 1970-01-01 UTC.'
  },
  nbf: {
    label: 'Not before',
    type: 'time',
    spec: 'RFC 7519',
    help: 'The token must not be accepted before this moment. Seconds since 1970-01-01 UTC.'
  },
  iat: {
    label: 'Issued at',
    type: 'time',
    spec: 'RFC 7519',
    help: 'When the token was issued; lets receivers judge its age. Seconds since 1970-01-01 UTC.'
  },
  jti: {
    label: 'Token ID',
    type: 'string',
    spec: 'RFC 7519',
    help: 'Unique ID of this token, used to detect replays or to revoke a single token.'
  },
  auth_time: {
    label: 'Authenticated at',
    type: 'time',
    spec: 'OpenID Connect',
    help: 'When the user actually authenticated (may be earlier than iat for refreshed tokens).'
  },
  nonce: {
    label: 'Nonce',
    type: 'string',
    spec: 'OpenID Connect',
    help: 'Value from the authentication request, echoed back to tie the ID token to that request and stop replays.'
  },
  azp: {
    label: 'Authorized party',
    type: 'string',
    spec: 'OpenID Connect',
    help: 'Client ID the token was issued to, when it differs from the audience.'
  },
  acr: {
    label: 'Auth context class',
    type: 'string',
    spec: 'OpenID Connect',
    help: 'Authentication context class reference: how strong the login was (e.g. a level of assurance).'
  },
  amr: {
    label: 'Auth methods',
    type: 'list',
    spec: 'OpenID Connect / RFC 8176',
    help: 'Authentication methods used, e.g. pwd, otp, mfa, hwk, fpt.'
  },
  sid: {
    label: 'Session ID',
    type: 'string',
    spec: 'OpenID Connect',
    help: 'Login session at the identity provider; used for logout across apps.'
  },
  name: {
    label: 'Name',
    type: 'string',
    spec: 'OpenID Connect',
    help: 'Full display name of the user.'
  },
  given_name: {
    label: 'Given name',
    type: 'string',
    spec: 'OpenID Connect',
    help: 'First name of the user.'
  },
  family_name: {
    label: 'Family name',
    type: 'string',
    spec: 'OpenID Connect',
    help: 'Last name of the user.'
  },
  preferred_username: {
    label: 'Username',
    type: 'string',
    spec: 'OpenID Connect',
    help: "Short name the user goes by; not guaranteed to be unique, so don't use it as an ID."
  },
  email: {
    label: 'Email',
    type: 'string',
    spec: 'OpenID Connect',
    help: 'Email address of the user.'
  },
  email_verified: {
    label: 'Email verified',
    type: 'bool',
    spec: 'OpenID Connect',
    help: 'Whether the identity provider has verified the email address.'
  },
  picture: {
    label: 'Picture',
    type: 'string',
    spec: 'OpenID Connect',
    help: "URL of the user's profile picture."
  },
  locale: {
    label: 'Locale',
    type: 'string',
    spec: 'OpenID Connect',
    help: 'Preferred language and region, e.g. uk-UA or en-US.'
  },
  scope: {
    label: 'Scopes',
    type: 'string',
    spec: 'RFC 8693 / OAuth 2.0',
    help: 'Granted permissions as one space-separated string, e.g. "read:users write:orders".'
  },
  scp: {
    label: 'Scopes (list)',
    type: 'list',
    spec: 'Azure AD / Okta',
    help: 'Granted permissions as a list (some providers use this instead of scope).'
  },
  client_id: {
    label: 'Client ID',
    type: 'string',
    spec: 'RFC 9068',
    help: 'OAuth client the access token was issued to.'
  },
  roles: {
    label: 'Roles',
    type: 'list',
    spec: 'common',
    help: 'Roles of the user or app, checked by APIs for authorization.'
  },
  groups: { label: 'Groups', type: 'list', spec: 'common', help: 'Groups the user belongs to.' },
  tid: {
    label: 'Tenant ID',
    type: 'string',
    spec: 'Azure AD',
    help: 'Directory (tenant) the user belongs to.'
  },
  oid: {
    label: 'Object ID',
    type: 'string',
    spec: 'Azure AD',
    help: 'Immutable ID of the user or service principal in the directory.'
  },
  cnf: {
    label: 'Confirmation',
    type: 'json',
    spec: 'RFC 7800',
    help: 'Proof-of-possession key binding, e.g. {"jkt": "<thumbprint>"} for DPoP.'
  },
  act: {
    label: 'Actor',
    type: 'json',
    spec: 'RFC 8693',
    help: 'Who is acting on behalf of the subject (token exchange / delegation).'
  }
}

/** Short names of claims and header fields, for tables. */
export const CLAIMS: Record<string, string> = {
  ...Object.fromEntries(Object.entries(CLAIM_INFO).map(([k, v]) => [k, v.label])),
  kid: 'Key ID',
  alg: 'Algorithm',
  typ: 'Type',
  cty: 'Content type'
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

export const ALGORITHMS = [
  'HS256',
  'HS384',
  'HS512',
  'RS256',
  'RS384',
  'RS512',
  'PS256',
  'PS384',
  'PS512',
  'ES256',
  'ES384',
  'ES512',
  'EdDSA'
] as const

export function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const jsonPart = (v: unknown): string =>
  bytesToBase64Url(new TextEncoder().encode(JSON.stringify(v)))

/** ECDSA hashes by curve size, not by the generic alg suffix rule (ES512 uses SHA-512 on P-521). */
function signParams(alg: string): AlgorithmIdentifier | RsaPssParams | EcdsaParams {
  return algorithm(alg).verifyAlg
}

/** Private key from a PKCS#8 PEM or a JWK with "d"; explains the formats WebCrypto can't read. */
async function importPrivateKey(text: string, alg: string): Promise<CryptoKey> {
  const { importAlg } = algorithm(alg)
  const t = text.trim()
  if (t.startsWith('{')) {
    const jwk: JsonWebKey & { use?: string } = { ...(JSON.parse(t) as JsonWebKey) }
    if (!jwk.d)
      throw new Error('This JWK has no "d": it is a public key, signing needs the private one')
    delete jwk.alg
    delete jwk.key_ops
    delete jwk.use
    return crypto.subtle.importKey('jwk', jwk, importAlg, false, ['sign'])
  }
  if (/BEGIN ENCRYPTED PRIVATE KEY/.test(t)) {
    throw new Error('Encrypted key: decrypt it first with openssl pkcs8 -in key.pem -out plain.pem')
  }
  if (/BEGIN (RSA|EC) PRIVATE KEY/.test(t)) {
    throw new Error('Convert this key to PKCS#8 first: openssl pkcs8 -topk8 -nocrypt -in key.pem')
  }
  if (!/BEGIN PRIVATE KEY/.test(t)) throw new Error('Expected a PEM private key (PKCS#8) or a JWK')
  return crypto.subtle.importKey('pkcs8', pemBody(t), importAlg, false, ['sign'])
}

export interface SignKey {
  /** HMAC secret, or private key (PKCS#8 PEM / JWK) for asymmetric algorithms. */
  key: string
  /** HMAC secret given as base64 / base64url instead of text. */
  secretBase64?: boolean
}

/** HMAC key length in bytes, for the RFC 7518 rule that it be at least as long as the hash. */
export function hmacKeyBytes(k: SignKey): number {
  try {
    return k.secretBase64
      ? base64UrlToBytes(k.key.trim()).length
      : new TextEncoder().encode(k.key).length
  } catch {
    return 0
  }
}

/** Builds and signs a JWS compact token; header.alg picks the algorithm. */
export async function signJwt(
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
  k: SignKey
): Promise<string> {
  const alg = String(header.alg ?? '')
  if (alg === 'none') throw new Error('alg "none" makes an unsigned token; pick a real algorithm')
  const { importAlg } = algorithm(alg)
  const data = `${jsonPart(header)}.${jsonPart(payload)}`
  let key: CryptoKey
  if (isHmac(alg)) {
    if (!k.key) throw new Error('Enter the shared secret')
    const raw = k.secretBase64 ? base64UrlToBytes(k.key.trim()) : new TextEncoder().encode(k.key)
    key = await crypto.subtle.importKey('raw', raw, importAlg, false, ['sign'])
  } else {
    if (!k.key.trim()) throw new Error('Enter the private key')
    key = await importPrivateKey(k.key, alg)
  }
  const sig = new Uint8Array(
    await crypto.subtle.sign(signParams(alg), key, new TextEncoder().encode(data))
  )
  return `${data}.${bytesToBase64Url(sig)}`
}

function toPem(label: string, der: ArrayBuffer): string {
  let bin = ''
  for (const b of new Uint8Array(der)) bin += String.fromCharCode(b)
  const body = btoa(bin).replace(/.{64}/g, '$&\n').trim()
  return `-----BEGIN ${label}-----\n${body}\n-----END ${label}-----\n`
}

/** New key pair for an asymmetric alg, as PKCS#8 / SPKI PEM (RSA keys are 2048-bit). */
export async function generateKeyPair(
  alg: string
): Promise<{ privatePem: string; publicPem: string }> {
  const { importAlg } = algorithm(alg)
  if (isHmac(alg)) throw new Error('HMAC algorithms use a shared secret, not a key pair')
  const base = importAlg as Algorithm
  const params = base.name.startsWith('RSA')
    ? { ...base, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }
    : base
  const pair = (await crypto.subtle.generateKey(params, true, ['sign', 'verify'])) as CryptoKeyPair
  return {
    privatePem: toPem('PRIVATE KEY', await crypto.subtle.exportKey('pkcs8', pair.privateKey)),
    publicPem: toPem('PUBLIC KEY', await crypto.subtle.exportKey('spki', pair.publicKey))
  }
}
