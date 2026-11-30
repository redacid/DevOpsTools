/** Standard 5-field cron (minute hour day-of-month month day-of-week), as in crontab and Kubernetes. */

export interface CronSchedule {
  minutes: number[]
  hours: number[]
  days: number[]
  months: number[]
  /** 0 = Sunday */
  weekdays: number[]
  /** Restricted (not "*"): when both are, a day matches if either does (Vixie cron rule). */
  daysRestricted: boolean
  weekdaysRestricted: boolean
  fields: string[]
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
]
export const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday'
]

export const MACROS: Record<string, string> = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *'
}

const FIELDS = [
  { name: 'minute', min: 0, max: 59 },
  { name: 'hour', min: 0, max: 23 },
  { name: 'day of month', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12, names: MONTHS },
  { name: 'day of week', min: 0, max: 7, names: DAYS }
]

function value(s: string, f: (typeof FIELDS)[number]): number {
  const named = f.names?.indexOf(s.toUpperCase()) ?? -1
  if (named >= 0) return named + f.min
  if (!/^\d+$/.test(s)) throw new Error(`Bad ${f.name} value "${s}"`)
  const n = Number(s)
  if (n < f.min || n > f.max) throw new Error(`${f.name} ${n} is out of range ${f.min}–${f.max}`)
  return n
}

function parseField(text: string, f: (typeof FIELDS)[number]): number[] {
  const out = new Set<number>()
  for (const part of text.split(',')) {
    const [range, stepText] = part.split('/')
    const step = stepText === undefined ? 1 : Number(stepText)
    if (!Number.isInteger(step) || step < 1) throw new Error(`Bad step in ${f.name} "${part}"`)
    let lo: number
    let hi: number
    if (range === '*') {
      lo = f.min
      hi = f.name === 'day of week' ? 6 : f.max
    } else if (range.includes('-')) {
      const [a, b] = range.split('-')
      lo = value(a, f)
      hi = value(b, f)
      if (lo > hi) throw new Error(`Backwards range in ${f.name} "${range}"`)
    } else {
      lo = value(range, f)
      // "5/15" means from 5 to the end in steps of 15.
      hi = stepText === undefined ? lo : f.max
    }
    for (let v = lo; v <= hi; v += step) out.add(f.name === 'day of week' ? v % 7 : v)
  }
  return [...out].sort((a, b) => a - b)
}

export function parseCron(expr: string): CronSchedule {
  const trimmed = expr.trim().replace(/\s+/g, ' ')
  if (trimmed === '@reboot') throw new Error('@reboot runs once at startup and has no schedule')
  const text = MACROS[trimmed.toLowerCase()] ?? trimmed
  const fields = text.split(' ')
  if (fields.length !== 5) {
    throw new Error(
      `Expected 5 fields (minute hour day month weekday), got ${fields.length}` +
        (fields.length === 6 ? '; seconds or year fields are not standard cron' : '')
    )
  }
  const [minutes, hours, days, months, weekdays] = fields.map((t, i) => parseField(t, FIELDS[i]))
  return {
    minutes,
    hours,
    days,
    months,
    weekdays,
    daysRestricted: fields[2] !== '*' && !fields[2].startsWith('*/'),
    weekdaysRestricted: fields[4] !== '*' && !fields[4].startsWith('*/'),
    fields
  }
}

/** Date parts in UTC or local time. */
const parts = (d: Date, utc: boolean): number[] =>
  utc
    ? [
        d.getUTCFullYear(),
        d.getUTCMonth(),
        d.getUTCDate(),
        d.getUTCHours(),
        d.getUTCMinutes(),
        d.getUTCDay()
      ]
    : [d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getDay()]

const make = (y: number, mo: number, d: number, h: number, mi: number, utc: boolean): Date =>
  utc ? new Date(Date.UTC(y, mo, d, h, mi)) : new Date(y, mo, d, h, mi)

function dayMatches(s: CronSchedule, day: number, weekday: number): boolean {
  const dom = s.days.includes(day)
  const dow = s.weekdays.includes(weekday)
  if (s.daysRestricted && s.weekdaysRestricted) return dom || dow
  return dom && dow
}

/** Next `count` run times strictly after `from`, searching up to 8 years ahead (Feb 29). */
export function nextRuns(s: CronSchedule, from: Date, count: number, utc = false): Date[] {
  const out: Date[] = []
  const start = new Date(from.getTime() + 60_000 - (from.getTime() % 60_000))
  let [y, mo, d] = parts(start, utc)
  const limit = y + 8
  while (out.length < count && y <= limit) {
    const day = make(y, mo, d, 0, 0, utc)
    const [yy, mm, dd, , , wd] = parts(day, utc)
    if (s.months.includes(mm + 1) && dayMatches(s, dd, wd)) {
      for (const h of s.hours) {
        for (const mi of s.minutes) {
          const t = make(yy, mm, dd, h, mi, utc)
          // Local times skipped by a DST change come out on another hour; drop them.
          if (parts(t, utc)[3] !== h) continue
          if (t >= start && out.length < count) out.push(t)
        }
      }
    }
    ;[y, mo, d] = parts(make(yy, mm, dd + 1, 0, 0, utc), utc)
  }
  return out
}

const pad = (n: number): string => String(n).padStart(2, '0')

function list(items: string[]): string {
  return items.length <= 1
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

/** Field text as words, using ranges and steps as written. */
function words(text: string, names?: string[], offset = 0): string {
  return list(
    text.split(',').map((part) => {
      const [range, step] = part.split('/')
      const n = (v: string): string =>
        names && /^\d+$/.test(v)
          ? names[(Number(v) - offset) % names.length]
          : names
            ? (names[names.map((x) => x.slice(0, 3).toUpperCase()).indexOf(v.toUpperCase())] ?? v)
            : v
      const base =
        range === '*'
          ? ''
          : range.includes('-')
            ? `${n(range.split('-')[0])} through ${n(range.split('-')[1])}`
            : n(range)
      if (step) return `every ${step}${base ? ` from ${base}` : ''}`
      return base
    })
  )
}

/** Plain-English description, e.g. "At 02:30, Monday through Friday". */
export function describe(s: CronSchedule): string {
  const [mi, h, dom, mon, dow] = s.fields
  let time: string
  if (/^\d+$/.test(mi) && /^\d+$/.test(h)) time = `At ${pad(+h)}:${pad(+mi)}`
  else if (/^\d+$/.test(mi) && h === '*')
    time = mi === '0' ? 'Every hour' : `At minute ${mi} of every hour`
  else if (mi === '*' && h === '*') time = 'Every minute'
  else if (/^\d+$/.test(mi) && /^[\d,]+$/.test(h))
    time = `At ${list(s.hours.map((x) => `${pad(x)}:${pad(+mi)}`))}`
  else {
    const m =
      mi === '*'
        ? 'every minute'
        : mi.startsWith('*/')
          ? `every ${mi.slice(2)} minutes`
          : `at minute ${words(mi)}`
    const hr =
      h === '*'
        ? ''
        : h.startsWith('*/')
          ? `, every ${h.slice(2)} hours`
          : `, during hour ${words(h)}`
    time = m.charAt(0).toUpperCase() + m.slice(1) + hr
  }
  const parts: string[] = [time]
  const dayText =
    dom === '*'
      ? ''
      : dom.startsWith('*/')
        ? `every ${dom.slice(2)} days`
        : `on day ${words(dom)} of the month`
  const dowText = dow === '*' ? '' : words(dow, DAY_NAMES)
  if (dayText && dowText && s.daysRestricted && s.weekdaysRestricted)
    parts.push(`${dayText} or on ${dowText}`)
  else {
    if (dayText) parts.push(dayText)
    if (dowText) parts.push(dow.includes('/') ? dowText : `on ${dowText}`)
  }
  if (mon.startsWith('*/')) parts.push(`every ${mon.slice(2)} months`)
  else if (mon !== '*') parts.push(`in ${words(mon, MONTH_NAMES, 1)}`)
  return parts.join(', ')
}
