import { describe, expect, it } from 'vitest'
import { duration, fmt, fromBytes, rateToBytes, toBytes, transferSeconds } from './units'

describe('units', () => {
  it('converts SI and IEC sizes', () => {
    expect(fromBytes(toBytes(1, 'GiB'), 'MB')).toBeCloseTo(1073.741824)
    expect(fromBytes(toBytes(500, 'GB'), 'GiB')).toBeCloseTo(465.661, 3)
    expect(toBytes(8, 'bit')).toBe(1)
  })

  it('computes transfer time from bit rates', () => {
    // 10 GB over 100 Mbit/s = 800 s
    expect(transferSeconds(toBytes(10, 'GB'), rateToBytes(100, 'Mbit/s'))).toBeCloseTo(800)
    expect(transferSeconds(1, 0)).toBe(Infinity)
  })

  it('formats durations and numbers', () => {
    expect(duration(800)).toBe('13 min 20 s')
    expect(duration(90061)).toBe('1 d 1 h 1 min 1 s')
    expect(duration(0.0125)).toBe('12.5 ms')
    expect(duration(2.5)).toBe('2.5 s')
    expect(fmt(1073.741824)).toBe('1,073.74')
    expect(fmt(0)).toBe('0')
    expect(fmt(1073741824)).toBe('1,073,741,824')
  })
})
