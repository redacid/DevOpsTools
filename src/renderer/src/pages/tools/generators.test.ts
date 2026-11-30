import { describe, expect, it } from 'vitest'
import {
  entropyBits,
  password,
  randomInt,
  randomSecret,
  uuidv7,
  type PasswordOptions
} from './generators'

const ALL: PasswordOptions = {
  length: 20,
  lower: true,
  upper: true,
  digits: true,
  symbols: true,
  noAmbiguous: false
}

describe('password', () => {
  it('has the length and one of each chosen set', () => {
    for (let i = 0; i < 50; i++) {
      const p = password({ ...ALL, length: 4 })
      expect(p).toHaveLength(4)
      expect(p).toMatch(/[a-z]/)
      expect(p).toMatch(/[A-Z]/)
      expect(p).toMatch(/\d/)
      expect(p).toMatch(/[^a-zA-Z\d]/)
    }
  })

  it('leaves out ambiguous characters', () => {
    const p = password({ ...ALL, length: 500, noAmbiguous: true })
    expect(p).not.toMatch(/[0Oo1lI|]/)
  })

  it('validates options', () => {
    expect(() =>
      password({ ...ALL, lower: false, upper: false, digits: false, symbols: false })
    ).toThrow()
    expect(() => password({ ...ALL, length: 3 })).toThrow(/at least 4/)
  })

  it('computes entropy', () => {
    expect(entropyBits({ ...ALL, upper: false, symbols: false, length: 10 })).toBeCloseTo(
      10 * Math.log2(36)
    )
  })
})

describe('randomInt', () => {
  it('stays in range and covers it', () => {
    const seen = new Set<number>()
    for (let i = 0; i < 2000; i++) seen.add(randomInt(7))
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4, 5, 6])
  })
})

describe('uuidv7', () => {
  it('has version 7, the RFC variant and the timestamp', () => {
    const u = uuidv7(0x0190_1234_5678)
    expect(u).toMatch(/^01901234-5678-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })

  it('sorts by time', () => {
    expect(uuidv7(1000) < uuidv7(2000)).toBe(true)
  })
})

describe('randomSecret', () => {
  it('encodes the requested bytes', () => {
    expect(randomSecret(32, 'hex')).toMatch(/^[0-9a-f]{64}$/)
    expect(randomSecret(32, 'base64')).toHaveLength(44)
    expect(randomSecret(32, 'base64url')).toMatch(/^[\w-]{43}$/)
  })
})
