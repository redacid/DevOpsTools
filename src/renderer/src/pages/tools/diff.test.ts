import { describe, expect, it } from 'vitest'
import { diffLines, normalizeStructured, stats } from './diff'

const ops = (a: string, b: string, key?: (s: string) => string): string =>
  diffLines(a.split('\n'), b.split('\n'), key)
    .map((l) => ({ same: ' ', add: '+', del: '-' })[l.op] + l.text)
    .join('|')

describe('diffLines', () => {
  it('finds a minimal edit', () => {
    expect(ops('a\nb\nc', 'a\nx\nc')).toBe(' a|-b|+x| c')
    expect(ops('a\nb', 'a\nb\nc')).toBe(' a| b|+c')
    expect(ops('x\na', 'a')).toBe('-x| a')
    expect(ops('', 'a')).toBe('-|+a')
    expect(ops('a\nb\nc', 'a\nb\nc')).toBe(' a| b| c')
  })

  it('numbers lines on both sides', () => {
    const d = diffLines(['a', 'b', 'c'], ['b', 'c', 'd'])
    expect(d).toEqual([
      { op: 'del', text: 'a', a: 1 },
      { op: 'same', text: 'b', a: 2, b: 1 },
      { op: 'same', text: 'c', a: 3, b: 2 },
      { op: 'add', text: 'd', b: 3 }
    ])
    expect(stats(d)).toEqual({ added: 1, removed: 1 })
  })

  it('can ignore whitespace', () => {
    expect(ops('a  b\nc', 'a b\nc', (s) => s.replace(/\s+/g, ' ').trim())).toBe(' a b| c')
  })

  it('handles larger inputs', () => {
    const a = Array.from({ length: 3000 }, (_, i) => `line ${i}`)
    const b = [...a]
    b[1500] = 'changed'
    b.push('end')
    expect(stats(diffLines(a, b))).toEqual({ added: 2, removed: 1 })
  })
})

describe('normalizeStructured', () => {
  it('ignores key order and formatting across JSON and YAML', () => {
    expect(normalizeStructured('{"b": 1, "a": {"y": [1,2], "x": "s"}}')).toBe(
      normalizeStructured('a:\n  x: s\n  y:\n    - 1\n    - 2\nb: 1\n')
    )
  })

  it('keeps multiple documents', () => {
    expect(normalizeStructured('a: 1\n---\nb: 2')).toBe('a: 1\n---\nb: 2')
  })

  it('reports parse errors', () => {
    expect(() => normalizeStructured('a: [1, 2')).toThrow()
  })
})
