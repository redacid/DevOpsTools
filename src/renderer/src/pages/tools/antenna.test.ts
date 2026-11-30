import { describe, expect, it } from 'vitest'
import { calculateAntenna, type AntennaInput } from './antenna'

const BASE: AntennaInput = {
  frequencyMHz: 433.92,
  wireDiameterMm: 0.75,
  powerW: 0.01,
  fraction: 0.25,
  mode: 'diameter',
  coilDiameterMm: 5,
  turns: 10,
  pitchMm: 3
}

describe('calculateAntenna', () => {
  it('sizes a quarter-wave helix at 433 MHz', () => {
    const r = calculateAntenna(BASE)
    expect(r.wavelengthMm).toBeCloseTo(690.9, 0)
    expect(r.targetLengthMm).toBeCloseTo(r.wavelengthMm / 4, 1)
    expect(Number.isInteger(r.turns)).toBe(true)
    expect(r.efficiency).toBeGreaterThan(0)
    expect(r.efficiency).toBeLessThanOrEqual(1)
  })

  it('matches the skin depth of copper', () => {
    // δ ≈ 66.1 / √f mm for copper
    expect(calculateAntenna(BASE).skinDepthMm).toBeCloseTo(66.1 / Math.sqrt(433.92e6), 4)
  })

  it('keeps the turn count in turns mode', () => {
    expect(calculateAntenna({ ...BASE, mode: 'turns' }).turns).toBe(10)
  })

  it('rejects invalid input', () => {
    expect(() => calculateAntenna({ ...BASE, frequencyMHz: NaN })).toThrow(/Frequency/)
    expect(() => calculateAntenna({ ...BASE, wireDiameterMm: 0 })).toThrow(/Wire/)
  })
})
