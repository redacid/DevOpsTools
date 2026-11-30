import { XMLBuilder, XMLParser, XMLValidator } from 'fast-xml-parser'
import { parseAllDocuments, stringify as yamlStringify } from 'yaml'

export type Format = 'json' | 'jsonl' | 'yaml' | 'xml'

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
      const obj = new XMLParser(XML_OPTS).parse(text) as Record<string, unknown>
      delete obj['?xml'] // the declaration is not data
      return { value: obj, multi: false }
    }
  }
}

function sortDeep(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortDeep)
  if (v && typeof v === 'object') {
    return Object.fromEntries(
      Object.keys(v)
        .sort()
        .map((k) => [k, sortDeep((v as Record<string, unknown>)[k])])
    )
  }
  return v
}

/** XML needs exactly one root element; wrap anything else. */
function xmlRoot(v: unknown): Record<string, unknown> {
  if (Array.isArray(v)) return { root: { item: v } }
  if (v && typeof v === 'object') {
    const keys = Object.keys(v)
    if (keys.length === 1 && !Array.isArray((v as Record<string, unknown>)[keys[0]])) {
      return v as Record<string, unknown>
    }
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
  }
}

export function convert(text: string, from: Format, to: Format, o: ConvertOptions): string {
  if (!text.trim()) return ''
  const { value, multi } = parse(text, from)
  return serialize(o.sortKeys ? sortDeep(value) : value, multi, to, o)
}
