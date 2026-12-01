import { describe, expect, it } from 'vitest'
import { dayOfYear, inZone, isoWeek, parseTime } from './timestamp'

describe('parseTime', () => {
  it.each([
    ['1764497702', 1764497702000, 's'],
    ['1764497702.5', 1764497702500, 's'],
    ['1764497702123', 1764497702123, 'ms'],
    ['1764497702123456', 1764497702123.456, 'µs'],
    ['1764497702123456789', 1764497702123, 'ns'],
    ['1_764_497_702', 1764497702000, 's'],
    ['-86400', -86400000, 's'],
    ['2025-11-30T10:15:02Z', 1764497702000, 'date'],
    ['Sun, 30 Nov 2025 10:15:02 GMT', 1764497702000, 'date']
  ])('%s', (input, ms, unit) => expect(parseTime(input)).toEqual({ ms, unit }))

  it('rejects junk', () => {
    expect(() => parseTime('')).toThrow(/Enter/)
    expect(() => parseTime('yesterday-ish')).toThrow(/Not a timestamp/)
  })
})

describe('calendar', () => {
  it.each([
    ['2025-12-29', 2026, 1],
    ['2026-01-01', 2026, 1],
    ['2027-01-01', 2026, 53],
    ['2025-11-30', 2025, 48]
  ])('ISO week of %s', (d, year, week) => expect(isoWeek(Date.parse(d))).toEqual({ year, week }))

  it('day of year', () => {
    expect(dayOfYear(Date.parse('2024-12-31T23:00:00Z'))).toBe(366)
    expect(dayOfYear(Date.parse('2025-01-01T00:00:00Z'))).toBe(1)
  })

  it('formats in a zone with its offset', () => {
    const t = Date.parse('2025-07-01T12:00:00Z')
    expect(inZone(t, 'Europe/Kyiv', false)).toBe('2025-07-01 15:00:00 +03:00')
    expect(inZone(t, 'UTC', false)).toBe('2025-07-01 12:00:00 +00:00')
    expect(inZone(t, 'Europe/Kyiv', true)).toBe('2025-07-01 03:00:00 PM +03:00')
    expect(inZone(Date.UTC(2025, 6, 1, 0, 5), 'UTC', true)).toBe('2025-07-01 12:05:00 AM +00:00')
    expect(inZone(t, 'Asia/Kolkata', false)).toBe('2025-07-01 17:30:00 +05:30')
  })
})

import { fromPickerValue, toPickerValue } from './timestamp'

describe('date-time picker values', () => {
  it('round-trips in UTC', () => {
    const ms = Date.UTC(2025, 10, 30, 10, 15, 2)
    expect(toPickerValue(ms, true)).toBe('2025-11-30T10:15:02')
    expect(fromPickerValue('2025-11-30T10:15:02', true)).toBe(ms)
    expect(fromPickerValue('2025-11-30T10:15', true)).toBe(Date.UTC(2025, 10, 30, 10, 15))
  })

  it('round-trips in local time', () => {
    const ms = new Date(2026, 2, 29, 3, 30, 0).getTime()
    expect(fromPickerValue(toPickerValue(ms, false), false)).toBe(ms)
  })

  it('rejects incomplete values and out-of-range years', () => {
    expect(fromPickerValue('2025-11-30', true)).toBeUndefined()
    expect(toPickerValue(Date.UTC(12000, 0, 1), true)).toBe('')
  })
})
