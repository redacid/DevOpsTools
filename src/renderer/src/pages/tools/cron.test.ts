import { describe as group, expect, it } from 'vitest'
import { describe, nextRuns, parseCron } from './cron'

const runs = (expr: string, from: string, n = 3): string[] =>
  nextRuns(parseCron(expr), new Date(from), n, true).map((d) => d.toISOString().slice(0, 16))

group('parseCron', () => {
  it('expands lists, ranges, steps and names', () => {
    const s = parseCron('*/15 9-17 1,15 JAN-MAR mon-fri')
    expect(s.minutes).toEqual([0, 15, 30, 45])
    expect(s.hours).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17])
    expect(s.days).toEqual([1, 15])
    expect(s.months).toEqual([1, 2, 3])
    expect(s.weekdays).toEqual([1, 2, 3, 4, 5])
  })

  it('treats 7 as Sunday and supports macros', () => {
    expect(parseCron('0 0 * * 7').weekdays).toEqual([0])
    expect(parseCron('@daily').fields).toEqual(['0', '0', '*', '*', '*'])
  })

  it('explains mistakes', () => {
    expect(() => parseCron('* * * *')).toThrow(/5 fields/)
    expect(() => parseCron('0 0 * * * *')).toThrow(/seconds/)
    expect(() => parseCron('60 * * * *')).toThrow(/minute 60 is out of range/)
    expect(() => parseCron('0 0 * FOO *')).toThrow(/Bad month/)
    expect(() => parseCron('@reboot')).toThrow(/startup/)
  })
})

group('nextRuns', () => {
  it('finds the next times in UTC', () => {
    expect(runs('30 2 * * 1-5', '2026-11-27T12:00:00Z')).toEqual([
      '2026-11-30T02:30',
      '2026-12-01T02:30',
      '2026-12-02T02:30'
    ])
  })

  it('matches day of month OR weekday when both are set', () => {
    // 1st of the month or any Monday
    expect(runs('0 0 1 * 1', '2026-11-28T00:00:00Z', 3)).toEqual([
      '2026-11-30T00:00',
      '2026-12-01T00:00',
      '2026-12-07T00:00'
    ])
  })

  it('handles leap days', () => {
    expect(runs('0 0 29 2 *', '2026-01-01T00:00:00Z', 2)).toEqual([
      '2028-02-29T00:00',
      '2032-02-29T00:00'
    ])
  })

  it('starts strictly after the given time', () => {
    expect(runs('* * * * *', '2026-11-30T10:00:00Z', 2)).toEqual([
      '2026-11-30T10:01',
      '2026-11-30T10:02'
    ])
  })
})

group('describe', () => {
  it.each([
    ['30 2 * * 1-5', 'At 02:30, on Monday through Friday'],
    ['*/5 * * * *', 'Every 5 minutes'],
    ['0 * * * *', 'Every hour'],
    ['0 9,18 * * *', 'At 09:00 and 18:00'],
    ['0 0 1 */3 *', 'At 00:00, on day 1 of the month, every 3 months'],
    ['@weekly', 'At 00:00, on Sunday'],
    ['15 10 * * MON', 'At 10:15, on Monday'],
    ['0 8 * JUN-AUG *', 'At 08:00, in June through August'],
    ['*/10 9-17 * * *', 'Every 10 minutes, during hour 9 through 17']
  ])('%s', (expr, text) => expect(describe(parseCron(expr))).toBe(text))
})
