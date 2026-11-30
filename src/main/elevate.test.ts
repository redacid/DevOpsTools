import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ BrowserWindow: { getAllWindows: () => [] } }))
vi.mock('./logger', () => ({ logger: { d: vi.fn(), i: vi.fn(), w: vi.fn(), e: vi.fn() } }))
vi.mock('./sysinfo', () => ({ commandExists: () => true }))
const { noNewPrivs } = await import('./elevate')

describe('noNewPrivs', () => {
  it('reads the flag from /proc/self/status', () => {
    expect(noNewPrivs('Name:\tdevopstools\nNoNewPrivs:\t1\nSeccomp:\t0\n')).toBe(true)
    expect(noNewPrivs('Name:\tdevopstools\nNoNewPrivs:\t0\nSeccomp:\t0\n')).toBe(false)
    expect(noNewPrivs('')).toBe(false)
  })

  it('is off for the test process', () => {
    expect(noNewPrivs()).toBe(false)
  })
})
