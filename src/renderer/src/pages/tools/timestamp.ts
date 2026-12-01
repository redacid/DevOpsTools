export type Unit = 's' | 'ms' | 'µs' | 'ns' | 'date'

export const UNIT_LABEL: Record<Unit, string> = {
  s: 'Unix seconds',
  ms: 'Unix milliseconds',
  µs: 'Unix microseconds',
  ns: 'Unix nanoseconds',
  date: 'Date text'
}

/**
 * Epoch numbers in s / ms / µs / ns (picked by magnitude) or a date string.
 * Returns milliseconds since the epoch.
 */
export function parseTime(input: string): { ms: number; unit: Unit } {
  const s = input.trim().replace(/[_,\s](?=\d)/g, '')
  if (!s) throw new Error('Enter a timestamp or a date')
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    const n = Number(s)
    const a = Math.abs(n)
    // 1e11 s is the year 5138; 1e14 ms the year 5138, and so on.
    if (a < 1e11) return { ms: n * 1000, unit: 's' }
    if (a < 1e14) return { ms: n, unit: 'ms' }
    if (a < 1e17) return { ms: n / 1000, unit: 'µs' }
    // Nanoseconds overflow double precision; BigInt keeps the millisecond part exact.
    if (!s.includes('.')) return { ms: Number(BigInt(s) / 1_000_000n), unit: 'ns' }
    return { ms: n / 1e6, unit: 'ns' }
  }
  const t = Date.parse(input.trim())
  if (Number.isNaN(t)) throw new Error(`Not a timestamp or a date I can read: "${input.trim()}"`)
  return { ms: t, unit: 'date' }
}

/** ISO 8601 week number and its year. */
export function isoWeek(ms: number): { year: number; week: number } {
  const d = new Date(ms)
  const day = (d.getUTCDay() + 6) % 7 // Monday = 0
  const thursday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day + 3))
  // The week belongs to the year its Thursday is in; count weeks from that year's 1 January.
  const year = thursday.getUTCFullYear()
  const week = 1 + Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / 86_400_000 / 7)
  return { year, week }
}

export function dayOfYear(ms: number): number {
  const d = new Date(ms)
  return Math.floor((ms - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86_400_000) + 1
}

/** Wall-clock time in an IANA zone with its UTC offset, e.g. "2025-11-30 12:15:02 +02:00". */
export function inZone(ms: number, timeZone: string): string {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZoneName: 'longOffset'
  })
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]))
  const offset = p.timeZoneName === 'GMT' ? '+00:00' : p.timeZoneName.replace('GMT', '')
  return `${p.year}-${p.month}-${p.day} ${p.hour === '24' ? '00' : p.hour}:${p.minute}:${p.second} ${offset}`
}

const pad = (n: number, w = 2): string => String(n).padStart(w, '0')

/** Value for <input type="datetime-local">: "YYYY-MM-DDTHH:mm:ss" in local time or UTC. */
export function toPickerValue(ms: number, utc: boolean): string {
  const d = new Date(ms)
  const [y, mo, day, h, mi, s] = utc
    ? [
        d.getUTCFullYear(),
        d.getUTCMonth() + 1,
        d.getUTCDate(),
        d.getUTCHours(),
        d.getUTCMinutes(),
        d.getUTCSeconds()
      ]
    : [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()]
  if (y < 0 || y > 9999) return ''
  return `${pad(y, 4)}-${pad(mo)}-${pad(day)}T${pad(h)}:${pad(mi)}:${pad(s)}`
}

/** Epoch ms for a datetime-local value read as local time or UTC; undefined when incomplete. */
export function fromPickerValue(value: string, utc: boolean): number | undefined {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/)
  if (!m) return undefined
  const [y, mo, d, h, mi, s] = m.slice(1).map((v) => Number(v ?? 0))
  return utc ? Date.UTC(y, mo - 1, d, h, mi, s) : new Date(y, mo - 1, d, h, mi, s).getTime()
}
