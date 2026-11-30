import { describe, expect, it } from 'vitest'
import { convert, type ConvertOptions } from './convert'

const O: ConvertOptions = { indent: 2, compact: false, sortKeys: false, xmlDeclaration: false }
const C = { ...O, compact: true }

describe('convert', () => {
  it('JSON → YAML → JSON round-trips', () => {
    const json = '{"name":"app","replicas":3,"tags":["a","b"],"note":"Привіт"}'
    expect(convert(convert(json, 'json', 'yaml', O), 'yaml', 'json', C)).toBe(json)
  })

  it('keeps multi-document YAML as documents through JSONL', () => {
    const yaml = 'kind: A\n---\nkind: B\n'
    expect(convert(yaml, 'yaml', 'jsonl', O)).toBe('{"kind":"A"}\n{"kind":"B"}')
    expect(convert(convert(yaml, 'yaml', 'jsonl', O), 'jsonl', 'yaml', O)).toBe(yaml)
  })

  it('maps XML attributes to @_ keys', () => {
    const out = JSON.parse(
      convert('<svc id="1"><port>80</port><port>443</port></svc>', 'xml', 'json', C)
    )
    expect(out.svc['@_id']).toBe('1')
    expect(out.svc.port).toEqual([80, 443])
  })

  it('sorts keys recursively', () => {
    expect(convert('{"b":1,"a":{"d":1,"c":2}}', 'json', 'json', { ...C, sortKeys: true })).toBe(
      '{"a":{"c":2,"d":1},"b":1}'
    )
  })

  it('converts CSV rows to objects and back', () => {
    const csv = 'name,age\nalice,30\nbob,25'
    const json = convert(csv, 'csv', 'json', C)
    expect(JSON.parse(json)).toEqual([
      { name: 'alice', age: 30 },
      { name: 'bob', age: 25 }
    ])
    expect(convert(json, 'json', 'csv', O).replace(/\r\n/g, '\n').trim()).toBe(csv)
  })

  it('reports where the input is broken', () => {
    expect(() => convert('{"a":', 'json', 'yaml', O)).toThrow()
    expect(() => convert('<a><b></a>', 'xml', 'json', O)).toThrow()
    expect(() => convert('{"a":1}\n{oops}', 'jsonl', 'json', O)).toThrow(/line 2/i)
  })
})
