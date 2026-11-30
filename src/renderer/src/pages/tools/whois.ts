export type Hop = { server: string; response: string }

export const DAY = 86_400_000

// Field names differ by registry; each entry lists the keys to look for, case-insensitive.
export const DATE_KEYS = {
  created: [
    'Creation Date',
    'created',
    'Registered on',
    'Registration Time',
    'registered',
    'RegDate'
  ],
  updated: ['Updated Date', 'last-modified', 'changed', 'Last updated', 'modified', 'Updated'],
  expires: [
    'Registry Expiry Date',
    'Registrar Registration Expiration Date',
    'Expiry Date',
    'Expiration Date',
    'Expiration Time',
    'expires',
    'paid-till'
  ]
}
export const TEXT_KEYS: [string, string[]][] = [
  ['Registrar', ['Registrar', 'registrar']],
  ['Network', ['NetRange', 'inetnum', 'inet6num']],
  ['CIDR', ['CIDR', 'route']],
  ['Name', ['NetName', 'netname']],
  ['Organisation', ['OrgName', 'org-name', 'Registrant Organization', 'descr']],
  ['Country', ['Country']]
]
export const LIST_KEYS: [string, string[]][] = [
  ['Name servers', ['Name Server', 'nserver']],
  ['Status', ['Domain Status', 'status']]
]

/** All values of `keys` in `text` ("Key: value" lines). */
export function values(text: string, keys: string[]): string[] {
  const names = keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  const re = new RegExp(`^\\s*(?:${names})\\s*:[ \\t]*(\\S.*?)\\s*$`, 'gim')
  return [...text.matchAll(re)].map((m) => m[1])
}

export function parseDate(s: string): number | undefined {
  const m = s.match(/(\d{4})[-./](\d{2})[-./](\d{2})/)
  const utcDay = m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : undefined
  // A bare date: read it as UTC (Date.parse takes non-ISO forms like 2026.01.31 as local time).
  if (utcDay !== undefined && !s.includes(':')) return utcDay
  const t = Date.parse(s)
  return Number.isNaN(t) ? utcDay : t
}

export type Summary = {
  dates: Partial<Record<keyof typeof DATE_KEYS, number>>
  text: [string, string][]
  lists: [string, string[]][]
}

/** Picks the common fields, preferring the most specific (last) server's answer. */
export function summarise(hops: Hop[]): Summary {
  const texts = hops.map((h) => h.response).reverse()
  const first = (keys: string[]): string | undefined =>
    texts.map((t) => values(t, keys)[0]).find(Boolean)
  const dates: Summary['dates'] = {}
  for (const [name, keys] of Object.entries(DATE_KEYS)) {
    const v = first(keys)
    const t = v && parseDate(v)
    if (t) dates[name as keyof typeof DATE_KEYS] = t
  }
  const text = TEXT_KEYS.map(
    ([label, keys]) => [label, first(keys)] as [string, string | undefined]
  ).filter((e): e is [string, string] => !!e[1])
  const lists = LIST_KEYS.map(([label, keys]) => {
    const found = texts.map((t) => values(t, keys)).find((v) => v.length) ?? []
    // Status lines often end with an ICANN URL; keep the code only.
    const clean = found.map((v) => (label === 'Status' ? v.split(/\s/)[0] : v.toLowerCase()))
    return [label, [...new Set(clean)]] as [string, string[]]
  }).filter((e) => e[1].length)
  return { dates, text, lists }
}

export const fmtDate = (t: number): string => new Date(t).toISOString().slice(0, 10)

export function span(ms: number): string {
  const days = Math.round(Math.abs(ms) / DAY)
  if (days < 60) return `${days} day${days === 1 ? '' : 's'}`
  if (days < 730) return `${Math.round(days / 30.4)} months`
  return `${(days / 365.25).toFixed(1)} years`
}
