import { XMLBuilder, XMLParser, XMLValidator } from 'fast-xml-parser'
import { parse as iniParse, stringify as iniStringify } from 'ini'
import Papa from 'papaparse'
import { parse as tomlParse, stringify as tomlStringify } from 'smol-toml'
import { parseAllDocuments, stringify as yamlStringify } from 'yaml'

export type Format = 'json' | 'jsonl' | 'yaml' | 'xml' | 'toml' | 'ini' | 'env' | 'csv' | 'tsv'

export const FORMAT_LABELS: Record<Format, string> = {
  json: 'JSON',
  jsonl: 'JSONL',
  yaml: 'YAML',
  xml: 'XML',
  toml: 'TOML',
  ini: 'INI',
  env: '.env',
  csv: 'CSV',
  tsv: 'TSV'
}

export interface ConvertOptions {
  indent: number
  /** JSON only: single line instead of indented */
  compact: boolean
  sortKeys: boolean
  xmlDeclaration: boolean
}

/** XML attributes become "@_name" keys and text next to attributes becomes "#text". */
const XML_OPTS = {
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  parseTagValue: true,
  parseAttributeValue: false,
  trimValues: true
}

/** `multi`: the input was a stream of documents (JSONL lines, `---`-separated YAML). */
interface Parsed {
  value: unknown
  multi: boolean
}

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)

// ---------- .env ----------

/** KEY=VALUE lines; supports `export`, # comments, 'literal' and "escaped" values. */
function parseEnv(text: string): Obj {
  const out: Obj = {}
  text.split('\n').forEach((raw, i) => {
    const line = raw.trim()
    if (!line || line.startsWith('#')) return
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)\s*=\s*(.*)$/)
    if (!m) throw new Error(`Line ${i + 1}: expected KEY=VALUE`)
    const [, key, rest] = m
    if (rest.startsWith('"')) {
      const q = rest.match(/^"((?:[^"\\]|\\.)*)"/)
      if (!q) throw new Error(`Line ${i + 1}: unterminated double quote`)
      out[key] = JSON.parse(`"${q[1]}"`)
    } else if (rest.startsWith("'")) {
      const q = rest.match(/^'([^']*)'/)
      if (!q) throw new Error(`Line ${i + 1}: unterminated single quote`)
      out[key] = q[1]
    } else {
      out[key] = rest.replace(/\s+#.*$/, '').trim()
    }
  })
  return out
}

function stringifyEnv(v: unknown): string {
  if (!isObj(v)) throw new Error('.env needs an object of key/value pairs')
  return Object.entries(v)
    .map(([k, val]) => {
      if (val !== null && typeof val === 'object') {
        throw new Error(`.env supports only flat values; "${k}" is nested`)
      }
      const s = val === null ? '' : String(val)
      if (/^[\w./:@,+-]*$/.test(s)) return `${k}=${s}`
      // Single quotes are literal (no $VAR expansion in docker compose / shells); fall back to
      // escaped double quotes only when the value itself has a ' or a newline.
      return `${k}=${/['\n]/.test(s) ? JSON.stringify(s) : `'${s}'`}`
    })
    .join('\n')
}

// ---------- CSV / TSV ----------

function parseTable(text: string, delimiter: string): unknown[] {
  const res = Papa.parse<Obj>(text.trim(), {
    header: true,
    delimiter,
    dynamicTyping: true,
    skipEmptyLines: true
  })
  if (res.errors.length) {
    const e = res.errors[0]
    // papaparse counts quote errors from the header line but field errors from the first data row.
    const line = (e.row ?? 0) + (e.type === 'Quotes' ? 1 : 2)
    throw new Error(`Line ${line}: ${e.message}`)
  }
  return res.data
}

function stringifyTable(v: unknown, delimiter: string): string {
  const rows = Array.isArray(v) ? v : [v]
  // Nested cells are kept as JSON text; scalar rows go into a single "value" column.
  const flat = rows.map((r) =>
    isObj(r)
      ? Object.fromEntries(
          Object.entries(r).map(([k, c]) => [
            k,
            c !== null && typeof c === 'object' ? JSON.stringify(c) : c
          ])
        )
      : { value: r }
  )
  // Union of all keys, so rows with extra fields don't lose columns.
  const columns = [...new Set(flat.flatMap((r) => Object.keys(r)))]
  return Papa.unparse(flat, { delimiter, columns })
}

// ---------- dispatch ----------

function parse(text: string, from: Format): Parsed {
  switch (from) {
    case 'json':
      return { value: JSON.parse(text), multi: false }
    case 'jsonl': {
      const value = text
        .split('\n')
        .map((l, i) => [l.trim(), i + 1] as const)
        .filter(([l]) => l)
        .map(([l, n]) => {
          try {
            return JSON.parse(l)
          } catch (err) {
            throw new Error(`Line ${n}: ${(err as Error).message}`, { cause: err })
          }
        })
      return { value, multi: true }
    }
    case 'yaml': {
      const docs = parseAllDocuments(text)
      if (!Array.isArray(docs)) return { value: null, multi: false } // empty input
      for (const d of docs) if (d.errors.length) throw d.errors[0]
      const values = docs.map((d) => d.toJS())
      // Multi-document YAML (e.g. a k8s manifest bundle) maps to an array.
      return values.length === 1
        ? { value: values[0], multi: false }
        : { value: values, multi: true }
    }
    case 'xml': {
      const valid = XMLValidator.validate(text)
      if (valid !== true) throw new Error(`Line ${valid.err.line}: ${valid.err.msg}`)
      const obj = new XMLParser(XML_OPTS).parse(text) as Obj
      delete obj['?xml'] // the declaration is not data
      return { value: obj, multi: false }
    }
    case 'toml':
      return { value: tomlParse(text), multi: false }
    case 'ini':
      return { value: iniParse(text), multi: false }
    case 'env':
      return { value: parseEnv(text), multi: false }
    case 'csv':
      return { value: parseTable(text, ','), multi: false }
    case 'tsv':
      return { value: parseTable(text, '\t'), multi: false }
  }
}

function sortDeep(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortDeep)
  if (isObj(v)) {
    return Object.fromEntries(
      Object.keys(v)
        .sort()
        .map((k) => [k, sortDeep(v[k])])
    )
  }
  return v
}

/** XML needs exactly one root element; wrap anything else. */
function xmlRoot(v: unknown): Obj {
  if (Array.isArray(v)) return { root: { item: v } }
  if (isObj(v)) {
    const keys = Object.keys(v)
    if (keys.length === 1 && !Array.isArray(v[keys[0]])) return v
    return { root: v }
  }
  return { root: v }
}

function serialize(v: unknown, multi: boolean, to: Format, o: ConvertOptions): string {
  switch (to) {
    case 'json':
      return JSON.stringify(v, null, o.compact ? 0 : o.indent)
    case 'jsonl':
      return (Array.isArray(v) ? v : [v]).map((x) => JSON.stringify(x)).join('\n')
    case 'yaml':
      // Document streams (JSONL, multi-doc YAML) go back out as `---`-separated documents.
      return multi && Array.isArray(v)
        ? v.map((d) => yamlStringify(d, { indent: o.indent })).join('---\n')
        : yamlStringify(v, { indent: o.indent })
    case 'xml': {
      const body = new XMLBuilder({
        ...XML_OPTS,
        format: true,
        indentBy: ' '.repeat(o.indent)
      }).build(xmlRoot(v)) as string
      return (o.xmlDeclaration ? '<?xml version="1.0" encoding="UTF-8"?>\n' : '') + body.trim()
    }
    case 'toml':
      if (!isObj(v)) throw new Error('TOML needs a table (object) at the top level')
      return tomlStringify(v)
    case 'ini':
      if (!isObj(v)) throw new Error('INI needs an object at the top level')
      return iniStringify(v).trim()
    case 'env':
      return stringifyEnv(v)
    case 'csv':
      return stringifyTable(v, ',')
    case 'tsv':
      return stringifyTable(v, '\t')
  }
}

export function convert(text: string, from: Format, to: Format, o: ConvertOptions): string {
  if (!text.trim()) return ''
  const { value, multi } = parse(text, from)
  return serialize(o.sortKeys ? sortDeep(value) : value, multi, to, o)
}
