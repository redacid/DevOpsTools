import { describe, expect, it } from 'vitest'
import {
  cmykToRgb,
  contrastRatio,
  formats,
  harmony,
  hexToRgb,
  hslToRgb,
  parseCssColor,
  rgbToCmyk,
  rgbToHex,
  rgbToHsl,
  tonalScale,
  wcagLevel
} from './color'

const BLUE = { r: 25, g: 118, b: 210 }

describe('color', () => {
  it('converts hex', () => {
    expect(hexToRgb('#1976d2')).toEqual(BLUE)
    expect(hexToRgb('fff')).toEqual({ r: 255, g: 255, b: 255 })
    expect(hexToRgb('#12345')).toBeUndefined()
    expect(rgbToHex(BLUE)).toBe('#1976D2')
  })

  it('parses eyedropper output, including Linux rgba with alpha 0', () => {
    expect(parseCssColor('#1976d2')).toEqual(BLUE)
    expect(parseCssColor('rgba(36, 36, 36, 0)')).toEqual({ r: 36, g: 36, b: 36 })
  })

  it('round-trips HSL and CMYK', () => {
    expect(rgbToHsl(BLUE)).toEqual([210, 79, 46])
    expect(hslToRgb(0, 100, 50)).toEqual({ r: 255, g: 0, b: 0 })
    expect(hslToRgb(120, 100, 25)).toEqual({ r: 0, g: 128, b: 0 })
    expect(cmykToRgb(...rgbToCmyk({ r: 255, g: 128, b: 0 }))).toEqual({ r: 255, g: 128, b: 0 })
  })

  it('computes WCAG contrast', () => {
    expect(contrastRatio({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 })).toBeCloseTo(21)
    expect(wcagLevel(4.6)).toBe('AA')
    expect(wcagLevel(2)).toBe('Fail')
  })

  it('builds harmonies and tonal scales', () => {
    const [same, comp] = harmony(BLUE, [0, 180])
    expect(same).toBe(BLUE)
    expect(rgbToHsl(comp)[0]).toBe(30)
    expect(tonalScale(BLUE)).toHaveLength(10)
  })

  it('formats INT as a signed ARGB int', () => {
    expect(Object.fromEntries(formats(BLUE)).INT).toBe('-15108398')
  })
})
