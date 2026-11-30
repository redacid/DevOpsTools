import YAML from 'yaml'

export type DiffLine =
  | { op: 'same'; text: string; a: number; b: number }
  | { op: 'del'; text: string; a: number }
  | { op: 'add'; text: string; b: number }

/**
 * Line diff with Myers' O(ND) algorithm. `key` decides which lines count as equal (e.g. with
 * whitespace ignored); the original text is kept in the output. Line numbers are 1-based.
 */
export function diffLines(
  a: string[],
  b: string[],
  key: (s: string) => string = (s) => s
): DiffLine[] {
  const ka = a.map(key)
  const kb = b.map(key)
  const n = ka.length
  const m = kb.length
  const max = n + m
  const v = new Map<number, number>([[1, 0]])
  const trace: Map<number, number>[] = []
  outer: for (let d = 0; d <= max; d++) {
    trace.push(new Map(v))
    for (let k = -d; k <= d; k += 2) {
      let x =
        k === -d || (k !== d && (v.get(k - 1) ?? -1) < (v.get(k + 1) ?? -1))
          ? (v.get(k + 1) ?? 0)
          : (v.get(k - 1) ?? 0) + 1
      let y = x - k
      while (x < n && y < m && ka[x] === kb[y]) {
        x++
        y++
      }
      v.set(k, x)
      if (x >= n && y >= m) break outer
    }
  }
  // Walk the trace backwards to recover the edit script.
  const out: DiffLine[] = []
  let x = n
  let y = m
  for (let d = trace.length - 1; d >= 0; d--) {
    const vd = trace[d]
    const k = x - y
    const prevK =
      k === -d || (k !== d && (vd.get(k - 1) ?? -1) < (vd.get(k + 1) ?? -1)) ? k + 1 : k - 1
    const prevX = vd.get(prevK) ?? 0
    const prevY = prevX - prevK
    while (x > prevX && y > prevY) {
      x--
      y--
      out.push({ op: 'same', text: b[y], a: x + 1, b: y + 1 })
    }
    if (d > 0) {
      if (x === prevX) out.push({ op: 'add', text: b[prevY], b: prevY + 1 })
      else out.push({ op: 'del', text: a[prevX], a: prevX + 1 })
    }
    x = prevX
    y = prevY
  }
  return out.reverse()
}

const sortDeep = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(sortDeep)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.keys(v as object)
            .sort()
            .map((k) => [k, sortDeep((v as Record<string, unknown>)[k])])
        )
      : v

/**
 * Re-serialises JSON or YAML (all documents) with sorted keys and fixed formatting, so the diff
 * shows only changes in data, not in key order, quoting or indentation.
 */
export function normalizeStructured(text: string): string {
  const docs = YAML.parseAllDocuments(text)
  const err = docs.flatMap((d) => d.errors)[0]
  if (err) throw new Error(err.message.split('\n')[0])
  return docs
    .map((d) => YAML.stringify(sortDeep(d.toJS()), { lineWidth: 0 }).trimEnd())
    .join('\n---\n')
}

export function stats(lines: DiffLine[]): { added: number; removed: number } {
  return {
    added: lines.filter((l) => l.op === 'add').length,
    removed: lines.filter((l) => l.op === 'del').length
  }
}
