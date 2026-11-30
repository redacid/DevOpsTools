export interface PasswordOptions {
  length: number
  lower: boolean
  upper: boolean
  digits: boolean
  symbols: boolean
  /** Leave out look-alikes: 0 O o 1 l I | */
  noAmbiguous: boolean
}

const SETS = {
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.<>?/~'
}
const AMBIGUOUS = /[0Oo1lI|]/g

/** Uniform random integer in [0, n) without modulo bias. */
export function randomInt(n: number): number {
  const limit = Math.floor(0x100000000 / n) * n
  const buf = new Uint32Array(1)
  do crypto.getRandomValues(buf)
  while (buf[0] >= limit)
  return buf[0] % n
}

function alphabets(o: PasswordOptions): string[] {
  return (['lower', 'upper', 'digits', 'symbols'] as const)
    .filter((k) => o[k])
    .map((k) => (o.noAmbiguous ? SETS[k].replace(AMBIGUOUS, '') : SETS[k]))
}

/** Random password with at least one character from each chosen set. */
export function password(o: PasswordOptions): string {
  const sets = alphabets(o)
  if (!sets.length) throw new Error('Choose at least one character set')
  if (o.length < sets.length) throw new Error(`Length must be at least ${sets.length}`)
  const all = sets.join('')
  const chars = sets.map((s) => s[randomInt(s.length)])
  while (chars.length < o.length) chars.push(all[randomInt(all.length)])
  // Fisher–Yates, so the guaranteed characters aren't always first.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}

/** Bits of entropy of a password drawn uniformly from the chosen alphabet. */
export const entropyBits = (o: PasswordOptions): number =>
  o.length * Math.log2(Math.max(1, alphabets(o).join('').length))

export function strength(bits: number): { label: string; color: string } {
  if (bits < 40) return { label: 'Weak', color: 'red' }
  if (bits < 64) return { label: 'Fair', color: 'orange' }
  if (bits < 100) return { label: 'Strong', color: 'green' }
  return { label: 'Very strong', color: 'teal' }
}

/** UUID version 7: 48-bit Unix ms timestamp, then random bits (RFC 9562); sorts by time. */
export function uuidv7(now = Date.now()): string {
  const b = new Uint8Array(16)
  crypto.getRandomValues(b)
  let t = now
  for (let i = 5; i >= 0; i--) {
    b[i] = t % 256
    t = Math.floor(t / 256)
  }
  b[6] = 0x70 | (b[6] & 0x0f)
  b[8] = 0x80 | (b[8] & 0x3f)
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export type SecretEncoding = 'hex' | 'base64' | 'base64url'

/** n random bytes, encoded, e.g. for API tokens or `openssl rand -hex 32`. */
export function randomSecret(bytes: number, enc: SecretEncoding): string {
  const b = new Uint8Array(bytes)
  crypto.getRandomValues(b)
  if (enc === 'hex') return [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  const b64 = btoa(String.fromCharCode(...b))
  return enc === 'base64' ? b64 : b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
