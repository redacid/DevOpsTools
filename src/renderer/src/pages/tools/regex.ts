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

export interface GenerateOptions {
  /** Wrap every field that varies between lines in a capture group. */
  capture?: boolean
}

/** Things recognised as one unit inside a line, tried before splitting into letters/digits. */
const ENTITIES: { kind: string; source: string }[] = [
  {
    kind: 'datetime',
    source: String.raw`\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?`
  },
  { kind: 'date', source: String.raw`\d{4}-\d{2}-\d{2}(?![\d:])` },
  // Apache/nginx access log time: 30/Nov/2025:10:15:02
  { kind: 'clfdate', source: String.raw`\d{2}\/[A-Z][a-z]{2}\/\d{4}:\d{2}:\d{2}:\d{2}` },
  {
    kind: 'uuid',
    source: String.raw`[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}`
  },
  { kind: 'url', source: String.raw`https?:\/\/[\w.-]+(?::\d+)?(?:\/[^\s"'<>]*)?` },
  { kind: 'email', source: String.raw`[\w.%+-]+@[\w-]+(?:\.[\w-]+)*\.[a-zA-Z]{2,}` },
  {
    kind: 'ipv4',
    source: String.raw`(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\d.])`
  },
  { kind: 'mac', source: String.raw`[0-9a-fA-F]{2}(?::[0-9a-fA-F]{2}){5}(?![\w:])` },
  // Hex hash / id: at least 7 chars with both a digit and a letter (git short sha and longer).
  { kind: 'hex', source: String.raw`(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,}(?![\w])` }
]
const ENTITY_RES = ENTITIES.map((e) => ({ ...e, re: new RegExp(e.source, 'y') }))
/** What goes into the generated pattern: the lexing lookarounds are dropped for readability. */
const ENTITY_SRC: Record<string, string> = {
  ...Object.fromEntries(ENTITIES.map((e) => [e.kind, e.source])),
  date: String.raw`\d{4}-\d{2}-\d{2}`,
  ipv4: String.raw`(?:\d{1,3}\.){3}\d{1,3}`,
  mac: String.raw`[0-9a-fA-F]{2}(?::[0-9a-fA-F]{2}){5}`,
  hex: '[0-9a-f]{7,}'
}

/** letters | int | dec (decimal number) | punct | an entity kind */
interface Tok {
  kind: string
  text: string
}

const escapeChar = (c: string): string => c.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
const escapeText = (t: string): string => [...t].map(escapeChar).join('')

/** Splits one whitespace-free field into tokens. */
function lexField(field: string): Tok[] {
  const out: Tok[] = []
  let i = 0
  scan: while (i < field.length) {
    for (const e of ENTITY_RES) {
      e.re.lastIndex = i
      const m = e.re.exec(field)
      if (m && m[0]) {
        out.push({ kind: e.kind, text: m[0] })
        i += m[0].length
        continue scan
      }
    }
    const rest = field.slice(i)
    // A decimal only when it isn't part of a dotted version/address like 1.30.1.
    const m = rest.match(/^\d+\.\d+(?![.\d])/) ?? rest.match(/^\d+/) ?? rest.match(/^\p{L}+/u)
    if (m) {
      const kind = /^\d+\.\d+$/.test(m[0]) ? 'dec' : /^\d/.test(m[0]) ? 'int' : 'letters'
      out.push({ kind, text: m[0] })
      i += m[0].length
    } else {
      out.push({ kind: 'punct', text: [...rest][0] })
      i += [...rest][0].length
    }
  }
  return out
}

/** Merges adjacent letters/int tokens into one alphanumeric token (coarser shape). */
function coarsen(toks: Tok[]): Tok[] {
  const out: Tok[] = []
  for (const t of toks) {
    const last = out.at(-1)
    const alnum = t.kind === 'letters' || t.kind === 'int'
    if (
      alnum &&
      last &&
      (last.kind === 'alnum' || last.kind === 'letters' || last.kind === 'int')
    ) {
      out[out.length - 1] = { kind: 'alnum', text: last.text + t.text }
    } else out.push(alnum ? { kind: 'alnum', text: t.text } : t)
  }
  return out
}

/** Shape used to decide whether lines line up; integers and decimals count as the same thing. */
const shape = (toks: Tok[]): string =>
  toks.map((t) => (t.kind === 'punct' ? `p${t.text}` : t.kind === 'dec' ? 'int' : t.kind)).join(' ')

const isAscii = (s: string): boolean => [...s].every((c) => c.charCodeAt(0) < 128)

/** Character class for a set of letter-only strings, by the case pattern they share. */
function letterClass(values: string[]): string {
  const ascii = values.every(isAscii)
  const [upper, lower, any] = ascii
    ? ['[A-Z]', '[a-z]', '[A-Za-z]']
    : ['\\p{Lu}', '\\p{Ll}', '\\p{L}']
  if (values.every((v) => v === v.toLowerCase())) return `${lower}+`
  if (values.every((v) => v === v.toUpperCase())) return `${upper}+`
  if (values.every((v) => /^\p{Lu}\p{Ll}*$/u.test(v))) return `${upper}${lower}*`
  return `${any}+`
}

const sameLength = (values: string[]): boolean => values.every((v) => v.length === values[0].length)

/** Pattern for one token position, given its value on every line. */
interface FieldContext {
  single: boolean
  /** The field is this one token (so its values are whole words, not word parts). */
  wholeField: boolean
  /** Some token in this field differs between lines. */
  fieldVaries: boolean
}

function generalizeToken(kind: string, values: string[], ctx: FieldContext): string {
  const distinct = [...new Set(values)]
  const numeric = kind === 'int' || kind === 'dec'
  // Several samples agreeing on a value means it's fixed text. One sample: only text (letters,
  // punctuation) is kept literally; numbers and entities are assumed to vary. Numbers that agree
  // inside a field that otherwise varies (the "1" in 1/1 vs 0/1) are treated as varying too.
  const fixed = ctx.single
    ? kind === 'letters'
    : distinct.length === 1 && !(numeric && ctx.fieldVaries)
  if (kind === 'punct' || fixed) return escapeText(values[0])
  switch (kind) {
    case 'int':
    case 'dec': {
      const decimals = values.filter((v) => v.includes('.')).length
      if (decimals === values.length) return '\\d+\\.\\d+'
      if (decimals > 0) return '\\d+(?:\\.\\d+)?'
      const len = values[0].length
      // Equal widths of 2+ digits look deliberate (status codes, years); one digit doesn't.
      if (!sameLength(values) || (!ctx.single && len === 1)) return '\\d+'
      return len === 1 ? '\\d' : `\\d{${len}}`
    }
    case 'letters': {
      // Small closed sets read as enumerations: log levels, HTTP methods, statuses.
      const upper = values.every((v) => v.length > 1 && v === v.toUpperCase() && isAscii(v))
      if (distinct.length <= 5 && (upper || (ctx.wholeField && distinct.length < values.length))) {
        return `(?:${distinct.map(escapeText).join('|')})`
      }
      const cls = letterClass(values)
      // A whole lower/upper-case word is usually an identifier (helm, k9s, s3cmd): allow digits.
      if (ctx.wholeField && cls === '[a-z]+') return '[a-z][a-z\\d]*'
      if (ctx.wholeField && cls === '[A-Z]+') return '[A-Z][A-Z\\d]*'
      return cls
    }
    case 'alnum': {
      const letters = values.join('').replace(/\d/g, '')
      const cls = !letters
        ? '\\d'
        : !isAscii(letters)
          ? '[\\p{L}\\d]'
          : letters === letters.toLowerCase()
            ? '[a-z\\d]'
            : letters === letters.toUpperCase()
              ? '[A-Z\\d]'
              : '[A-Za-z\\d]'
      // Fixed width only for id-like values (pod suffixes, codes), not for words.
      return sameLength(values) && values[0].length >= 4 && /\d/.test(values.join(''))
        ? `${cls}{${values[0].length}}`
        : `${cls}+`
    }
    default:
      return ENTITY_SRC[kind]
  }
}

/** Pattern for one whitespace-separated column across lines; undefined if no common shape. */
function generalizeField(values: string[], single: boolean): { source: string; varies: boolean } {
  if (!single && values.every((v) => v === values[0])) {
    return { source: escapeText(values[0]), varies: false }
  }
  for (const lex of [lexField, (f: string) => coarsen(lexField(f))]) {
    const toks = values.map(lex)
    if (toks.every((t) => shape(t) === shape(toks[0]))) {
      const ctx: FieldContext = {
        single,
        wholeField: toks[0].length === 1,
        fieldVaries: toks[0].some((_, i) => toks.some((x) => x[i].text !== toks[0][i].text))
      }
      return {
        source: toks[0]
          .map((t, i) =>
            generalizeToken(
              t.kind,
              toks.map((x) => x[i].text),
              ctx
            )
          )
          .join(''),
        varies: true
      }
    }
  }
  return { source: '\\S+', varies: true }
}

/**
 * Builds a pattern that matches every non-empty line of `text` as a whole.
 *
 * Lines are split into whitespace-separated fields and compared column by column: text that is
 * the same on every line stays literal, text that differs is generalised (numbers, words by
 * case, small upper-case sets as alternatives, and entities such as dates, IPs, UUIDs, emails,
 * URLs, hashes). With a single line, numbers and entities are generalised and words kept.
 * Lines with a different number of fields become separate alternatives.
 */
export function generateRegex(text: string, opts: GenerateOptions = {}): Generated | undefined {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  if (!lines.length) return undefined

  // Whole-line match of a known pattern beats a structural guess.
  for (const p of KNOWN_PATTERNS) {
    const re = new RegExp(`^(?:${p.source})$`)
    if (lines.every((l) => re.test(l))) return { source: p.source, flags: 'g' }
  }

  const single = lines.length === 1
  const byWidth = new Map<number, string[][]>()
  for (const l of lines) {
    const fields = l.split(/\s+/)
    byWidth.set(fields.length, [...(byWidth.get(fields.length) ?? []), fields])
  }

  const alternatives = [...byWidth.values()].map((rows) =>
    rows[0]
      .map((_, col) => {
        // A width seen on only one line has nothing to compare against: generalise it like a
        // single sample (numbers and entities vary) instead of copying it literally.
        const f = generalizeField(
          rows.map((r) => r[col]),
          rows.length === 1
        )
        if (!opts.capture || !f.varies) return f.source
        // (?:A|B) becomes (A|B) rather than ((?:A|B)).
        return /^\(\?:[^()]*\)$/.test(f.source) ? `(${f.source.slice(3)}` : `(${f.source})`
      })
      .join('\\s+')
  )
  const body = alternatives.length === 1 ? alternatives[0] : `(?:${alternatives.join('|')})`
  const unicode = body.includes('\\p{')
  // Anchor per line when there are several lines, so each line is one full match.
  return single
    ? { source: body, flags: unicode ? 'gu' : 'g' }
    : { source: `^${body}$`, flags: unicode ? 'gmu' : 'gm' }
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
