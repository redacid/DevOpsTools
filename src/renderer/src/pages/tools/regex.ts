/** Well-known patterns: offered when found in the text, and preferred by the generator. */
export const KNOWN_PATTERNS: { name: string; source: string }[] = [
  { name: 'Email', source: String.raw`[\w.%+-]+@[\w.-]+\.[a-zA-Z]{2,}` },
  { name: 'URL', source: String.raw`https?:\/\/[\w.-]+(?::\d+)?(?:\/[^\s"'<>]*)?` },
  {
    name: 'IPv4',
    source: String.raw`\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b`
  },
  {
    name: 'UUID',
    source: String.raw`\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b`
  },
  {
    name: 'ISO date/time',
    source: String.raw`\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?\b`
  },
  {
    name: 'Semver',
    source: String.raw`\bv?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?\b`
  }
]

export interface Generated {
  source: string
  flags: string
}

/** Character-class run: digits, upper/lower ASCII letters, other letters, whitespace, or a literal. */
interface Token {
  kind: string
  n: number
}

const escapeChar = (c: string): string => c.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')

function kindOf(c: string): string {
  if (/\d/.test(c)) return '\\d'
  if (/[A-Z]/.test(c)) return '[A-Z]'
  if (/[a-z]/.test(c)) return '[a-z]'
  if (/\p{L}/u.test(c)) return '\\p{L}'
  if (/\s/.test(c)) return '\\s'
  return `lit:${c}`
}

function tokenize(line: string): Token[] {
  const tokens: Token[] = []
  for (const c of line) {
    const kind = kindOf(c)
    const last = tokens.at(-1)
    // Literals are never merged into runs: "--" stays two explicit characters.
    if (last && last.kind === kind && !kind.startsWith('lit:')) last.n++
    else tokens.push({ kind, n: 1 })
  }
  return tokens
}

function render(kind: string, min: number, max: number): string {
  if (kind.startsWith('lit:')) return escapeChar(kind.slice(4))
  if (kind === '\\s') return '\\s+'
  if (min === max) return min === 1 ? kind : `${kind}{${min}}`
  return `${kind}{${min},${max}}`
}

/**
 * Builds a pattern matching every non-empty line of `text`.
 * Lines with the same shape (same sequence of character classes) are merged into one pattern
 * with {min,max} counts; otherwise each distinct shape becomes an alternative.
 */
export function generateRegex(text: string): Generated | undefined {
  const lines = text.split('\n').filter((l) => l.trim())
  if (!lines.length) return undefined

  // Whole-line match of a known pattern beats a structural guess.
  for (const p of KNOWN_PATTERNS) {
    const re = new RegExp(`^(?:${p.source})$`)
    if (lines.every((l) => re.test(l.trim()))) return { source: p.source, flags: 'g' }
  }

  const shapes = lines.map(tokenize)
  const groups = new Map<string, Token[][]>()
  for (const s of shapes) {
    const key = s.map((t) => t.kind).join('\u0000')
    groups.set(key, [...(groups.get(key) ?? []), s])
  }

  const alternatives = [...groups.values()].map((members) =>
    members[0]
      .map((t, i) => {
        const counts = members.map((m) => m[i].n)
        return render(t.kind, Math.min(...counts), Math.max(...counts))
      })
      .join('')
  )
  const body = alternatives.length === 1 ? alternatives[0] : `(?:${alternatives.join('|')})`
  const unicode = body.includes('\\p{L}')
  // Anchor per line when there are several lines, so each line is one full match.
  return lines.length > 1
    ? { source: `^${body}$`, flags: unicode ? 'gmu' : 'gm' }
    : { source: body, flags: unicode ? 'gu' : 'g' }
}

export interface Match {
  index: number
  value: string
  groups: { name: string; value: string | undefined }[]
}

const MAX_MATCHES = 1000

/** All matches, capped; matchAll steps past zero-length matches itself, so `a*` can't hang. */
export function findMatches(re: RegExp, text: string): Match[] {
  const out: Match[] = []
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')
  for (const m of text.matchAll(g)) {
    out.push({
      index: m.index ?? 0,
      value: m[0],
      // Numbered groups, then named ones (a named group also has a number, so it appears twice).
      groups: [
        ...m.slice(1).map((value, i) => ({ name: `$${i + 1}`, value })),
        ...Object.entries(m.groups ?? {}).map(([name, value]) => ({ name, value }))
      ]
    })
    if (out.length >= MAX_MATCHES) break
  }
  return out
}
