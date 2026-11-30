import { describe, expect, it } from 'vitest'
import { calculateSubnet, parsePrefix } from './subnet'

const rows = (ip: string, mask = '24'): Record<string, string> =>
  Object.fromEntries(calculateSubnet(ip, mask).rows)

describe('calculateSubnet', () => {
  it('computes a /24', () => {
    const r = rows('192.168.1.77')
    expect(r.CIDR).toBe('192.168.1.0/24')
    expect(r.Broadcast).toBe('192.168.1.255')
    expect(r['First host']).toBe('192.168.1.1')
    expect(r['Last host']).toBe('192.168.1.254')
    expect(r['Usable hosts']).toBe('254')
  })

  it('takes an inline prefix over the mask field', () => {
    expect(rows('10.20.37.140/22', '8').CIDR).toBe('10.20.36.0/22')
  })

  it('treats /31 and /32 as having no network/broadcast reservation', () => {
    expect(rows('10.0.0.0/31')['Usable hosts']).toBe('2')
    expect(rows('10.0.0.5/32')['First host']).toBe('10.0.0.5')
  })

  it('handles /0', () => {
    expect(rows('8.8.8.8/0')['Total addresses']).toBe('4,294,967,296')
  })

  it('rejects bad input', () => {
    expect(() => calculateSubnet('10.0.0', '24')).toThrow(/4 octets/)
    expect(() => calculateSubnet('10.0.0.256', '24')).toThrow(/octet/)
    expect(() => calculateSubnet('10.0.0.1', '33')).toThrow(/0–32/)
  })
})

describe('parsePrefix', () => {
  it('accepts prefixes and dotted masks', () => {
    expect(parsePrefix('/20')).toBe(20)
    expect(parsePrefix('255.255.240.0')).toBe(20)
    expect(parsePrefix('0.0.0.0')).toBe(0)
  })

  it('rejects non-contiguous masks', () => {
    expect(() => parsePrefix('255.0.255.0')).toThrow(/contiguous/)
  })
})
