/**
 * Helical (spiral) wire antenna estimator, ported from the Kotlin app.
 * Geometry, skin depth, wire resistance and inductance are physics; gain, impedance,
 * efficiency clamps and range are the original app's empirical heuristics.
 */

export const FRACTIONS = [
  { value: '1', label: '1λ (full wave)', factor: 1 },
  { value: '1/2', label: 'λ/2 (half wave)', factor: 1 / 2 },
  { value: '1/3', label: 'λ/3 (third wave)', factor: 1 / 3 },
  { value: '1/4', label: 'λ/4 (quarter wave)', factor: 1 / 4 }
]

export const FREQUENCY_PRESETS = [
  { label: 'ISM EU 433 MHz', mhz: 433.92 },
  { label: 'ISM EU 868 MHz', mhz: 868.3 },
  { label: 'ISM US 315 MHz', mhz: 315 },
  { label: 'ISM US 915 MHz', mhz: 915 },
  { label: 'Wi-Fi / BT 2.4 GHz', mhz: 2440 },
  { label: 'Wi-Fi 5 GHz ch 36', mhz: 5180 },
  { label: 'Wi-Fi 5 GHz ch 100', mhz: 5500 },
  { label: 'Wi-Fi 5 GHz ch 149', mhz: 5745 },
  { label: 'GPS L1', mhz: 1575.42 },
  { label: 'LoRa EU', mhz: 868 },
  { label: 'LoRa US', mhz: 915 }
]

export interface AntennaInput {
  frequencyMHz: number
  wireDiameterMm: number
  powerW: number
  fraction: number
  mode: 'diameter' | 'turns'
  coilDiameterMm: number
  turns: number
  pitchMm: number
}

export interface AntennaResult {
  wavelengthMm: number
  targetLengthMm: number
  actualLengthMm: number
  turns: number
  coilDiameterMm: number
  coilHeightMm: number
  inductanceUH: number
  skinDepthMm: number
  skinUsage: number
  wireResistance: number
  radiationResistance: number
  efficiency: number
  q: number
  gainDbi: number
  eirpW: number
  impedance: number
  bandwidthMHz: number
  rangeM: number
  wireQuality: string
  recommendations: string[]
}

const C = 299_792_458
const MU0 = 4e-7 * Math.PI
const COPPER_SIGMA = 5.96e7 // S/m at 20 °C
const COPPER_RHO = 1.72e-8 // Ω·m at 20 °C
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

export function calculateAntenna(i: AntennaInput): AntennaResult {
  if (!(i.frequencyMHz > 0)) throw new Error('Frequency must be greater than 0')
  if (!(i.wireDiameterMm > 0)) throw new Error('Wire diameter must be greater than 0')
  if (!(i.powerW > 0)) throw new Error('Power must be greater than 0')
  if (!(i.pitchMm >= i.wireDiameterMm)) {
    throw new Error('Pitch between turn centres cannot be less than the wire diameter')
  }

  const f = i.frequencyMHz * 1e6
  const wavelength = C / f // m
  const targetLengthMm = wavelength * i.fraction * 1000

  let coilDiameterMm: number
  let turns: number
  if (i.mode === 'diameter') {
    if (!(i.coilDiameterMm > 0)) throw new Error('Coil diameter must be greater than 0')
    coilDiameterMm = i.coilDiameterMm
    // Rounded (not truncated like the Kotlin version) so the wire length stays closest to target.
    turns = clamp(Math.round(targetLengthMm / (Math.PI * coilDiameterMm)), 2, 30)
  } else {
    if (!(Number.isInteger(i.turns) && i.turns > 0)) {
      throw new Error('Number of turns must be a positive integer')
    }
    turns = i.turns
    coilDiameterMm = targetLengthMm / turns / Math.PI
  }

  const coilHeightMm = (turns - 1) * i.pitchMm
  const circumferenceMm = Math.PI * coilDiameterMm
  const actualLengthMm = Math.hypot(circumferenceMm, i.pitchMm) * turns
  const actualLength = actualLengthMm / 1000

  // Skin effect: δ = √(2 / (ω μ σ))
  const skinDepthMm = Math.sqrt(2 / (2 * Math.PI * f * MU0 * COPPER_SIGMA)) * 1000
  const wireRadiusMm = i.wireDiameterMm / 2
  const skinUsage =
    wireRadiusMm <= skinDepthMm
      ? 1
      : 1 - Math.max(0, wireRadiusMm - skinDepthMm) ** 2 / wireRadiusMm ** 2

  const wireArea = Math.PI * (i.wireDiameterMm / 2000) ** 2
  const acResistance = (COPPER_RHO * actualLength) / (wireArea * skinUsage)
  const r = i.pitchMm / i.wireDiameterMm
  // Proximity-effect loss factor from turn spacing.
  const proximity = r <= 1.05 ? 2.5 : r <= 1.2 ? 1.8 : r <= 2 ? 1.4 : r <= 3 ? 1.2 : 1.1
  const wireResistance = acResistance * proximity

  const lenWl = actualLength / wavelength
  const radiationResistance =
    lenWl < 0.1
      ? 790 * lenWl ** 2
      : lenWl < 0.5
        ? 36.6 * lenWl ** 2
        : 73.1 * Math.max(0, (lenWl - 0.25) ** 2) + 9.1
  const efficiency = clamp(radiationResistance / (radiationResistance + wireResistance), 0.15, 0.98)

  const skinRatio = wireRadiusMm / skinDepthMm
  // At RF the current flows in a ~δ-thick surface layer, so loss falls as the diameter (perimeter)
  // grows. A thick wire is never "wasteful" electrically; the Kotlin version advised thinning it.
  const wireQuality =
    skinRatio < 1
      ? 'Thinner than the skin layer: resistance close to DC'
      : `Current flows in the outer ${(skinDepthMm * 1000).toFixed(1)} µm; thicker wire = lower loss`

  // Wheeler: L[µH] = r²N² / (9r + 10l) with inches → r²N² / (228.6r + 254l) with mm.
  // (The Kotlin version used 22.86/25.4, overstating inductance 10×.)
  const radiusMm = coilDiameterMm / 2
  const inductanceUH =
    coilHeightMm > 0 ? (radiusMm ** 2 * turns ** 2) / (228.6 * radiusMm + 254 * coilHeightMm) : 0
  const reactance = 2 * Math.PI * f * inductanceUH * 1e-6
  const q = wireResistance > 0 && reactance > 0 ? clamp(reactance / wireResistance, 5, 200) : 50

  const circWl = circumferenceMm / 1000 / wavelength
  const gainDbi = clamp(
    turns <= 2
      ? -2 + 4 * circWl
      : turns <= 6
        ? 6 * Math.log10(Math.max(1, turns * circWl * 10))
        : turns <= 12
          ? 2 + 8 * Math.log10(Math.max(1, turns * circWl * 5))
          : 4 + 10 * Math.log10(Math.max(1, turns * circWl * 2)),
    -5,
    12
  )
  const eirpW = i.powerW * 10 ** (gainDbi / 10) * efficiency

  const baseImpedance =
    circWl < 0.3 ? 20 + 40 * circWl : circWl < 1 ? 35 + 25 * circWl : 60 + 15 * (circWl - 1)
  const impedance = clamp(baseImpedance * (1 + (1 - efficiency) * 0.8), 15, 300)
  const bandwidthMHz = Math.max(0.5, i.frequencyMHz / q)

  const rxSensitivity =
    i.frequencyMHz < 200 ? -115 : i.frequencyMHz < 500 ? -110 : i.frequencyMHz < 1000 ? -105 : -100
  const eirpDbm = 10 * Math.log10(i.powerW * 1000) + gainDbi + 10 * Math.log10(efficiency)
  const budget = eirpDbm - rxSensitivity - 25 // 25 dB link margin
  const rangeM = budget > 0 ? clamp((C / (4 * Math.PI * f)) * 10 ** (budget / 20) * 0.3, 5, 500) : 5

  const rec: string[] = [
    `Wind ${turns} turns of ${i.wireDiameterMm} mm copper wire on a ${coilDiameterMm.toFixed(2)} mm former, pitch ${i.pitchMm} mm (coil height ${coilHeightMm.toFixed(1)} mm).`
  ]
  if (Math.abs(actualLengthMm - targetLengthMm) / targetLengthMm > 0.05) {
    rec.push(
      `Wire length ${actualLengthMm.toFixed(0)} mm differs from the ${targetLengthMm.toFixed(0)} mm target by more than 5% — adjust the diameter or use "fixed turns" mode.`
    )
  }
  if (skinRatio < 1) {
    rec.push(
      `Wire is thinner than the skin layer; ≥ ${(skinDepthMm * 2).toFixed(3)} mm would lower resistance.`
    )
  }
  if (efficiency < 0.5) rec.push('Low efficiency: use thicker wire or fewer turns.')
  if (q > 100) rec.push(`High Q (${q.toFixed(0)}): narrowband, needs precise tuning.`)
  else if (q < 20) rec.push(`Low Q (${q.toFixed(0)}): broadband behaviour.`)
  if (i.powerW > 10)
    rec.push('High power: ensure good matching (SWR < 1.5) to protect the transmitter.')
  if (Math.abs(i.frequencyMHz - 433.92) < 0.01) {
    rec.push('433 MHz ISM band: observe local regulatory power limits.')
  }

  return {
    wavelengthMm: wavelength * 1000,
    targetLengthMm,
    actualLengthMm,
    turns,
    coilDiameterMm,
    coilHeightMm,
    inductanceUH,
    skinDepthMm,
    skinUsage,
    wireResistance,
    radiationResistance,
    efficiency,
    q,
    gainDbi,
    eirpW,
    impedance,
    bandwidthMHz,
    rangeM,
    wireQuality,
    recommendations: rec
  }
}
