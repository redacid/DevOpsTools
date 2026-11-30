import { describe, expect, it, vi } from 'vitest'

vi.mock('./logger', () => ({ logger: { d: vi.fn(), i: vi.fn(), w: vi.fn(), e: vi.fn() } }))
vi.mock('./sysinfo', () => ({ commandExists: () => true }))

const { extractVersion } = await import('./version')

describe('extractVersion', () => {
  it.each([
    ['v1.30.1', 'v1.30.1'],
    ['1.2.3-rc.1', '1.2.3-rc.1'],
    ['Client Version: v1.30.1\nKustomize Version: v5.0.4', 'v1.30.1'],
    ['jq-1.7.1', '1.7.1'],
    ['Terraform v1.9.0\non linux_amd64', 'v1.9.0'],
    ['no version here', 'no version here']
  ])('%j → %s', (out, v) => expect(extractVersion(out)).toBe(v))

  it('uses a custom pattern first', () => {
    expect(extractVersion('build 42 (1.2.3)', String.raw`build (\d+)`)).toBe('42')
  })

  it('falls back when the custom pattern is invalid', () => {
    expect(extractVersion('tool 1.2.3', '(')).toBe('1.2.3')
  })

  it('truncates long unparseable output', () => {
    expect(extractVersion('x'.repeat(80))).toHaveLength(50)
  })
})
