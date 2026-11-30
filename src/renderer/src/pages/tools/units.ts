/** Bytes per unit: SI (kB = 1000) and IEC (KiB = 1024), plus bits. */
export const SIZE_UNITS: [string, number][] = [
  ['bit', 1 / 8],
  ['B', 1],
  ['kB', 1e3],
  ['MB', 1e6],
  ['GB', 1e9],
  ['TB', 1e12],
  ['PB', 1e15],
  ['KiB', 1024],
  ['MiB', 1024 ** 2],
  ['GiB', 1024 ** 3],
  ['TiB', 1024 ** 4],
  ['PiB', 1024 ** 5]
]

/** Bytes per second per rate unit (network speeds are in bits, SI). */
export const RATE_UNITS: [string, number][] = [
  ['bit/s', 1 / 8],
  ['kbit/s', 1e3 / 8],
  ['Mbit/s', 1e6 / 8],
  ['Gbit/s', 1e9 / 8],
  ['B/s', 1],
  ['kB/s', 1e3],
  ['MB/s', 1e6],
  ['GB/s', 1e9],
  ['MiB/s', 1024 ** 2]
]

const factor = (units: [string, number][], unit: string): number => {
  const f = units.find(([u]) => u === unit)?.[1]
  if (f === undefined) throw new Error(`Unknown unit ${unit}`)
  return f
}

export const toBytes = (value: number, unit: string): number => value * factor(SIZE_UNITS, unit)
export const fromBytes = (bytes: number, unit: string): number => bytes / factor(SIZE_UNITS, unit)
export const rateToBytes = (value: number, unit: string): number => value * factor(RATE_UNITS, unit)

/** Seconds to move `bytes` at `bytesPerSecond`. */
export const transferSeconds = (bytes: number, bytesPerSecond: number): number =>
  bytesPerSecond > 0 ? bytes / bytesPerSecond : Infinity

/** "1 d 2 h 3 min 4.5 s", largest units first; sub-second values in ms. */
export function duration(seconds: number): string {
  if (!Number.isFinite(seconds)) return '∞'
  if (seconds < 1) return `${(seconds * 1000).toPrecision(3)} ms`
  const parts: string[] = []
  let s = seconds
  for (const [label, size] of [
    ['d', 86400],
    ['h', 3600],
    ['min', 60]
  ] as const) {
    if (s >= size) {
      parts.push(`${Math.floor(s / size)} ${label}`)
      s %= size
    }
  }
  if (s > 0 || !parts.length) parts.push(`${Number(s.toFixed(parts.length ? 0 : 2))} s`)
  return parts.join(' ')
}

/** Readable number: up to 6 significant digits, no exponent for everyday sizes. */
export function fmt(n: number): string {
  if (n === 0) return '0'
  if (Math.abs(n) >= 1e15 || Math.abs(n) < 1e-6) return n.toExponential(4)
  // Whole numbers (byte counts) exactly, not rounded to 6 digits.
  if (Number.isInteger(n)) return n.toLocaleString('en-US')
  return Number(n.toPrecision(6)).toLocaleString('en-US', { maximumFractionDigits: 6 })
}
