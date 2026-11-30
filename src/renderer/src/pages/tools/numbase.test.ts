import { describe, expect, it } from 'vitest'
import { formatBase, formatChar, formatPerms, parseBase, parseChar, parsePerms } from './numbase'

describe('parseBase', () => {
  it('accepts prefixes, signs and separators', () => {
    expect(parseBase('0xDEAD_BEEF', 16, /^0x/i)).toBe(0xdeadbeefn)
    expect(parseBase('-1,000', 10, null)).toBe(-1000n)
    expect(parseBase('0b1010 1010', 2, /^0b/i)).toBe(170n)
  })

  it('has no size limit', () => {
    expect(parseBase('18446744073709551616', 10, null)).toBe(2n ** 64n)
  })

  it('names the bad digit', () => {
    expect(() => parseBase('19', 8, /^0o/i)).toThrow(/"9" is not a base 8 digit/)
    expect(() => parseBase('', 10, null)).toThrow(/Enter a number/)
  })
})

describe('formatBase', () => {
  it('groups digits', () => {
    expect(formatBase(305419896n, 10, 0, true)).toBe('305,419,896')
    expect(formatBase(0x12345678n, 16, 0, true)).toBe('1234 5678')
    expect(formatBase(0x12345678n, 16, 0, false)).toBe('12345678')
  })

  it("uses two's complement and padding with a width", () => {
    expect(formatBase(-1n, 16, 8, false)).toBe('FF')
    expect(formatBase(-128n, 2, 8, true)).toBe('1000 0000')
    expect(formatBase(5n, 2, 16, false)).toBe('0000000000000101')
    expect(formatBase(-1n, 16, 0, false)).toBe('-1')
  })
})

describe('Unix permissions', () => {
  it.each([
    [0o755n, 'rwxr-xr-x'],
    [0o2755n, 'rwxr-sr-x'],
    [0o1777n, 'rwxrwxrwt'],
    [0o4644n, 'rwSr--r--'],
    [0n, '---------']
  ])('%s ⇄ %s', (n, s) => {
    expect(formatPerms(n)).toBe(s)
    expect(parsePerms(s)).toBe(n)
  })

  it('accepts ls -l output and rejects out of range', () => {
    expect(parsePerms('drwxr-xr-x')).toBe(0o755n)
    expect(formatPerms(0o10000n)).toBe('')
    expect(() => parsePerms('rwx')).toThrow()
  })
})

describe('Unicode character', () => {
  it('converts code points', () => {
    expect(parseChar('Ї')).toBe(0x407n)
    expect(formatChar(0x1f642n)).toBe('🙂')
    expect(formatChar(0x0an)).toBe('')
    expect(formatChar(0xd800n)).toBe('')
    expect(() => parseChar('ab')).toThrow()
  })
})
