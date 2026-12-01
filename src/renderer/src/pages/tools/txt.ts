/** A TXT record split for display: what it is, and its value or parts. */
export interface TxtRecord {
  /** "SPF", "DMARC", "DKIM", "BIMI", "MTA-STS", "TLS-RPT", a verification key, or '' for free text. */
  kind: string
  /** Value without the kind prefix. */
  value: string
  /** SPF terms or DMARC/DKIM tags, shown one by one instead of one long line. */
  parts?: string[]
}

const TAGGED: [RegExp, string][] = [
  [/^v=DMARC1\b/i, 'DMARC'],
  [/^v=DKIM1\b/i, 'DKIM'],
  [/^v=BIMI1\b/i, 'BIMI'],
  [/^v=STSv1\b/i, 'MTA-STS'],
  [/^v=TLSRPTv1\b/i, 'TLS-RPT']
]

export function parseTxt(text: string): TxtRecord {
  const s = text.trim()
  if (/^v=spf1\b/i.test(s)) {
    const parts = s.split(/\s+/).slice(1)
    return { kind: 'SPF', value: parts.join(' '), parts }
  }
  for (const [re, kind] of TAGGED) {
    if (re.test(s)) {
      const parts = s
        .split(';')
        .map((p) => p.trim())
        .filter((p) => p && !re.test(p))
      return { kind, value: parts.join('; '), parts }
    }
  }
  // "google-site-verification=abc", "MS=ms123"; a key has no spaces and is not the whole value.
  const m = s.match(/^([\w.@-]{1,64})=(.+)$/s)
  if (m) return { kind: m[1], value: m[2] }
  return { kind: '', value: s }
}

/** Mail policy records first, then verification keys by name, free text last. */
export function sortTxt<T extends TxtRecord>(records: T[]): T[] {
  const rank = (r: TxtRecord): number => (r.parts ? 0 : r.kind ? 1 : 2)
  return [...records].sort(
    (a, b) => rank(a) - rank(b) || a.kind.localeCompare(b.kind, 'en', { sensitivity: 'base' })
  )
}
