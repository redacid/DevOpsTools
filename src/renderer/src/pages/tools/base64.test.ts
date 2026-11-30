import { describe, expect, it } from 'vitest'
import { decode, encode } from './base64'

describe('base64', () => {
  it('encodes UTF-8', () => {
    expect(encode('Hi!🙂', false)).toBe('SGkh8J+Zgg==')
    expect(encode('Hi!🙂', true)).toBe('SGkh8J-Zgg')
  })

  it('round-trips large input', () => {
    const big = 'Привіт '.repeat(20000)
    expect(decode(encode(big, false))).toBe(big)
  })

  it('decodes URL-safe, unpadded and wrapped input', () => {
    expect(decode('SGkh8J-Zgg')).toBe('Hi!🙂')
    expect(decode('SGkh\n8J+Z\ngg==')).toBe('Hi!🙂')
  })

  it('rejects invalid input', () => {
    expect(() => decode('abc$')).toThrow(/outside Base64/)
    expect(() => decode('abcde')).toThrow(/length/)
    expect(() => decode('//79')).toThrow(/binary/)
  })
})
