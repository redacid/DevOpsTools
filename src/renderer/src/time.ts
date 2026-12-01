/** Human span like "3 days", "5 months", "2.1 years". */
export function span(ms: number): string {
  const s = Math.abs(ms) / 1000
  if (s < 90) return `${Math.round(s)} seconds`
  if (s < 5400) return `${Math.round(s / 60)} minutes`
  if (s < 129600) return `${Math.round(s / 3600)} hours`
  const days = Math.round(s / 86400)
  if (days < 60) return `${days} day${days === 1 ? '' : 's'}`
  if (days < 730) return `${Math.round(days / 30.4)} months`
  return `${(days / 365.25).toFixed(1)} years`
}

export type ClockFormat = 'auto' | '24h' | '12h'
const CLOCK_KEY = 'devopstools:clock'

export function savedClock(): ClockFormat {
  try {
    const v = localStorage.getItem(CLOCK_KEY)
    if (v === '24h' || v === '12h') return v
  } catch {
    // no storage (tests, blocked): follow the system
  }
  return 'auto'
}

/** Read once at load; changing the setting reloads the window, like the language. */
export const hour12 = ((): boolean => {
  const c = savedClock()
  if (c !== 'auto') return c === '12h'
  const cycle = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hourCycle
  return cycle === 'h11' || cycle === 'h12'
})()

export function setClock(c: ClockFormat): void {
  try {
    if (c === 'auto') localStorage.removeItem(CLOCK_KEY)
    else localStorage.setItem(CLOCK_KEY, c)
  } catch {
    return
  }
  location.reload()
}

export interface DateTimeOptions {
  /** IANA zone; local time when left out. */
  timeZone?: string
  /** Include the date part (default true). */
  date?: boolean
  /** Include seconds (default true). */
  seconds?: boolean
  /** Append the UTC offset, e.g. "+02:00". */
  offset?: boolean
  /** 12-hour clock with AM/PM; defaults to the setting. */
  h12?: boolean
}

/** "2025-11-30 14:05:09" or "2025-11-30 02:05:09 PM", per the time format setting. */
export function dateTime(ms: number, o: DateTimeOptions = {}): string {
  const { timeZone, date = true, seconds = true, offset = false, h12 = hour12 } = o
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: seconds ? '2-digit' : undefined,
    hourCycle: h12 ? 'h12' : 'h23',
    timeZoneName: offset ? 'longOffset' : undefined
  })
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]))
  let s = `${p.hour}:${p.minute}${seconds ? `:${p.second}` : ''}${h12 ? ` ${p.dayPeriod}` : ''}`
  if (date) s = `${p.year}-${p.month}-${p.day} ${s}`
  if (offset) s += ` ${p.timeZoneName === 'GMT' ? '+00:00' : p.timeZoneName.replace('GMT', '')}`
  return s
}

/** Hour of the day as a label: "14:00" or "2 PM"; short gives "14" or "2p" for axes. */
export function hourLabel(h: number, short = false, h12 = hour12): string {
  if (!h12) return short ? String(h) : `${String(h).padStart(2, '0')}:00`
  const n = h % 12 || 12
  return short ? `${n}${h < 12 ? 'a' : 'p'}` : `${n} ${h < 12 ? 'AM' : 'PM'}`
}
