export const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz'
export const abs = (n: bigint): bigint => (n < 0n ? -n : n)

/** Arbitrary-size parse via BigInt; accepts a sign, 0x/0o/0b prefixes, and `_`, `,` or space separators. */
export function parseBase(input: string, base: number, prefix: RegExp | null): bigint {
  let s = input
    .trim()
    .toLowerCase()
    .replace(/[_,\s]/g, '')
  const negative = s.startsWith('-')
  if (negative || s.startsWith('+')) s = s.slice(1)
  if (prefix) s = s.replace(prefix, '')
  if (!s) throw new Error('Enter a number')
  let n = 0n
  for (const c of s) {
    const d = DIGITS.indexOf(c)
    if (d < 0 || d >= base) {
      throw new Error(
        `"${c}" is not a base ${base} digit (allowed: ${DIGITS.slice(0, base).toUpperCase()})`
      )
    }
    n = n * BigInt(base) + BigInt(d)
  }
  return negative ? -n : n
}

/**
 * With a fixed width, negative values are shown as two's complement and power-of-two bases are
 * zero-padded to the width. Digits are grouped from the right (4 for binary/hex, 3 for decimal).
 */
export function formatBase(n: bigint, base: number, width: number, pretty: boolean): string {
  let v = n
  let pad = 0
  if (width) {
    if (v < 0n) v += 1n << BigInt(width)
    const bitsPerDigit = Math.log2(base)
    if (Number.isInteger(bitsPerDigit)) pad = Math.ceil(width / bitsPerDigit)
  }
  const neg = v < 0n
  const digits = abs(v).toString(base).toUpperCase().padStart(pad, '0')
  const size = !pretty ? 0 : base === 2 || base === 16 ? 4 : base === 10 ? 3 : 0
  const grouped = size
    ? digits.replace(new RegExp(`\\B(?=(.{${size}})+$)`, 'g'), base === 10 ? ',' : ' ')
    : digits
  return (neg ? '-' : '') + grouped
}

// Unix mode bits: [mask, char] for each of the 9 rwx positions; special bits replace x.
export const PERM = [0o400, 0o200, 0o100, 0o40, 0o20, 0o10, 0o4, 0o2, 0o1]
export const SPECIAL: Record<number, [number, string]> = {
  2: [0o4000, 's'],
  5: [0o2000, 's'],
  8: [0o1000, 't']
}

export function formatPerms(v: bigint): string {
  if (v < 0n || v > 0o7777n) return ''
  const n = Number(v)
  return PERM.map((mask, i) => {
    const set = (n & mask) !== 0
    const special = SPECIAL[i]
    if (special && n & special[0]) return set ? special[1] : special[1].toUpperCase()
    return set ? 'rwx'[i % 3] : '-'
  }).join('')
}

export function parsePerms(text: string): bigint {
  // Allow a leading file type char as printed by `ls -l` (e.g. -rwxr-xr-x, drwxr-xr-x).
  const s = text.trim().replace(/^[-dlcbps](?=.{9}$)/, '')
  if (!/^[r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-]$/.test(s)) {
    throw new Error('Permissions look like rwxr-xr-x (s/S for setuid/setgid, t/T for sticky)')
  }
  let n = 0
  ;[...s].forEach((c, i) => {
    const special = SPECIAL[i]
    if (special && (c === special[1] || c === special[1].toUpperCase())) n |= special[0]
    if (c !== '-' && c !== 'S' && c !== 'T') n |= PERM[i]
  })
  return BigInt(n)
}

export function formatChar(v: bigint): string {
  if (v < 0x20n || v > 0x10ffffn || (v >= 0x7fn && v < 0xa0n) || (v >= 0xd800n && v <= 0xdfffn))
    return ''
  return String.fromCodePoint(Number(v))
}

export function parseChar(text: string): bigint {
  const chars = [...text]
  if (chars.length !== 1) throw new Error('Enter a single character')
  return BigInt(chars[0].codePointAt(0)!)
}
