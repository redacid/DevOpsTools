import { describe, expect, it } from 'vitest'
import { parseTxt, sortTxt } from './txt'

describe('parseTxt', () => {
  it('splits SPF into terms', () => {
    expect(parseTxt('v=spf1 ip4:192.0.2.0/24 include:_spf.google.com ~all')).toEqual({
      kind: 'SPF',
      value: 'ip4:192.0.2.0/24 include:_spf.google.com ~all',
      parts: ['ip4:192.0.2.0/24', 'include:_spf.google.com', '~all']
    })
  })
  it('splits DMARC tags', () => {
    expect(parseTxt('v=DMARC1; p=reject; rua=mailto:d@example.com;').parts).toEqual([
      'p=reject',
      'rua=mailto:d@example.com'
    ])
  })
  it('names verification keys', () => {
    expect(parseTxt('google-site-verification=UTM-3ak')).toEqual({
      kind: 'google-site-verification',
      value: 'UTM-3ak'
    })
    expect(parseTxt('MS=ms58704441').kind).toBe('MS')
  })
  it('keeps free text whole', () => {
    expect(parseTxt('TAILSCALE-xOzo')).toEqual({ kind: '', value: 'TAILSCALE-xOzo' })
    expect(parseTxt('hello world=1')).toEqual({ kind: '', value: 'hello world=1' })
  })
  it('sorts policies, then keys, then text', () => {
    const r = sortTxt(['zzz', 'b=1', 'v=spf1 -all', 'A=2'].map(parseTxt))
    expect(r.map((x) => x.kind)).toEqual(['SPF', 'A', 'b', ''])
  })
})
