export interface Rgb {
  r: number
  g: number
  b: number
}

const clamp255 = (v: number): number => Math.min(255, Math.max(0, Math.round(v)))
const round = (v: number, d = 0): number => Math.round(v * 10 ** d) / 10 ** d

export function hexToRgb(hex: string): Rgb | undefined {
  let h = hex.trim().replace(/^#/, '')
  if (/^[0-9a-f]{3}$/i.test(h)) h = [...h].map((c) => c + c).join('')
  if (!/^[0-9a-f]{6}$/i.test(h)) return undefined
  const n = parseInt(h, 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

/**
 * Hex or `rgb()/rgba()` → Rgb (alpha ignored). EyeDropper's `sRGBHex` is specified as "#rrggbb",
 * but Chromium on Linux returns e.g. "rgba(36, 36, 36, 0)".
 */
export function parseCssColor(s: string): Rgb | undefined {
  const m = s.trim().match(/^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/i)
  if (!m) return hexToRgb(s)
  const [r, g, b] = m.slice(1, 4).map(Number)
  return r <= 255 && g <= 255 && b <= 255 ? { r, g, b } : undefined
}

export const rgbToHex = ({ r, g, b }: Rgb): string =>
  '#' +
  [r, g, b]
    .map((v) => clamp255(v).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()

/** h in degrees, s/l in percent */
export function rgbToHsl({ r, g, b }: Rgb): [number, number, number] {
  const [R, G, B] = [r / 255, g / 255, b / 255]
  const max = Math.max(R, G, B)
  const min = Math.min(R, G, B)
  const l = (max + min) / 2
  const d = max - min
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  return [round(hue(R, G, B, max, d)), round(s * 100), round(l * 100)]
}

/** h in degrees, s/v in percent */
export function rgbToHsv({ r, g, b }: Rgb): [number, number, number] {
  const [R, G, B] = [r / 255, g / 255, b / 255]
  const max = Math.max(R, G, B)
  const d = max - Math.min(R, G, B)
  return [round(hue(R, G, B, max, d)), round(max === 0 ? 0 : (d / max) * 100), round(max * 100)]
}

function hue(R: number, G: number, B: number, max: number, d: number): number {
  if (d === 0) return 0
  const h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4
  return (h * 60 + 360) % 360
}

/** c/m/y/k in percent */
export function rgbToCmyk({ r, g, b }: Rgb): [number, number, number, number] {
  const [R, G, B] = [r / 255, g / 255, b / 255]
  const k = 1 - Math.max(R, G, B)
  if (k === 1) return [0, 0, 0, 100]
  return [
    round(((1 - R - k) / (1 - k)) * 100),
    round(((1 - G - k) / (1 - k)) * 100),
    round(((1 - B - k) / (1 - k)) * 100),
    round(k * 100)
  ]
}

export function cmykToRgb(c: number, m: number, y: number, k: number): Rgb {
  const f = (x: number): number => clamp255(255 * (1 - x / 100) * (1 - k / 100))
  return { r: f(c), g: f(m), b: f(y) }
}

/** WCAG 2.x relative luminance (sRGB, 0.04045 threshold per the current spec). */
export function luminance({ r, g, b }: Rgb): number {
  const lin = (v: number): number => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** WCAG level for normal-size text. */
export const wcagLevel = (ratio: number): string =>
  ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'AA large' : 'Fail'

export const BLINDNESS = [
  { value: 'normal', label: 'Normal vision' },
  { value: 'protanopia', label: 'Protanopia (no red)' },
  { value: 'deuteranopia', label: 'Deuteranopia (no green)' },
  { value: 'tritanopia', label: 'Tritanopia (no blue)' },
  { value: 'protanomaly', label: 'Protanomaly (weak red)' },
  { value: 'deuteranomaly', label: 'Deuteranomaly (weak green)' },
  { value: 'tritanomaly', label: 'Tritanomaly (weak blue)' },
  { value: 'achromatopsia', label: 'Achromatopsia (no colour)' }
] as const

export type Blindness = (typeof BLINDNESS)[number]['value']

/** Approximate 3×3 simulation matrices (same set as the Kotlin app). */
const MATRICES: Record<Exclude<Blindness, 'normal' | 'achromatopsia'>, number[]> = {
  protanopia: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
  deuteranopia: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
  tritanopia: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
  protanomaly: [0.817, 0.183, 0, 0.333, 0.667, 0, 0, 0.125, 0.875],
  deuteranomaly: [0.8, 0.2, 0, 0.258, 0.742, 0, 0, 0.142, 0.858],
  tritanomaly: [0.967, 0.033, 0, 0, 0.733, 0.267, 0, 0.183, 0.817]
}

export function simulate(c: Rgb, type: Blindness): Rgb {
  if (type === 'normal') return c
  if (type === 'achromatopsia') {
    const y = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b
    return { r: clamp255(y), g: clamp255(y), b: clamp255(y) }
  }
  const m = MATRICES[type]
  return {
    r: clamp255(m[0] * c.r + m[1] * c.g + m[2] * c.b),
    g: clamp255(m[3] * c.r + m[4] * c.g + m[5] * c.b),
    b: clamp255(m[6] * c.r + m[7] * c.g + m[8] * c.b)
  }
}

export function formats(c: Rgb): [string, string][] {
  const [h, s, l] = rgbToHsl(c)
  const [hv, sv, v] = rgbToHsv(c)
  const [cc, m, y, k] = rgbToCmyk(c)
  return [
    ['HEX', rgbToHex(c)],
    ['RGB', `rgb(${c.r}, ${c.g}, ${c.b})`],
    ['HSL', `hsl(${h}, ${s}%, ${l}%)`],
    ['HSV', `hsv(${hv}, ${sv}%, ${v}%)`],
    ['CMYK', `cmyk(${cc}%, ${m}%, ${y}%, ${k}%)`],
    // Same as the Kotlin app's Color.toArgb(): opaque ARGB as a signed 32-bit int.
    ['INT', String((0xff << 24) | (c.r << 16) | (c.g << 8) | c.b | 0)]
  ]
}

/** h in degrees, s/l in percent */
export function hslToRgb(h: number, s: number, l: number): Rgb {
  const S = s / 100
  const L = l / 100
  const f = (n: number): number => {
    const k = (n + h / 30) % 12
    return (L - S * Math.min(L, 1 - L) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255
  }
  return { r: clamp255(f(0)), g: clamp255(f(8)), b: clamp255(f(4)) }
}

/** Colour-wheel harmonies: hue offsets in degrees, same saturation and lightness. */
export const HARMONIES: [string, number[]][] = [
  ['Complementary', [0, 180]],
  ['Analogous', [-30, 0, 30]],
  ['Triadic', [0, 120, 240]],
  ['Split complementary', [0, 150, 210]],
  ['Tetradic', [0, 90, 180, 270]]
]

export function harmony(c: Rgb, offsets: number[]): Rgb[] {
  const [h, s, l] = rgbToHsl(c)
  return offsets.map((o) => (o === 0 ? c : hslToRgb((h + o + 360) % 360, s, l)))
}

/** Same hue and saturation from light to dark, in 10% lightness steps. */
export function tonalScale(c: Rgb): Rgb[] {
  const [h, s] = rgbToHsl(c)
  return [95, 90, 80, 70, 60, 50, 40, 30, 20, 10].map((l) => hslToRgb(h, s, l))
}
