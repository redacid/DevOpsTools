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

import { allocate, cidr, findOverlaps, parseCidr, prefixForHosts, splitEqual } from './subnet'

describe('planner', () => {
  it('parses aligned CIDRs only', () => {
    expect(parseCidr('10.0.0.0/16')).toEqual({ network: 0x0a000000, prefix: 16 })
    expect(() => parseCidr('10.0.1.0/16')).toThrow(/host bits set; the network is 10.0.0.0\/16/)
    expect(() => parseCidr('10.0.0.0')).toThrow(/needs a prefix/)
  })

  it('sizes subnets for host counts', () => {
    expect(prefixForHosts(254)).toBe(24)
    expect(prefixForHosts(255)).toBe(23)
    expect(prefixForHosts(2)).toBe(30)
    expect(prefixForHosts(1)).toBe(32)
  })

  it('allocates VLSM, largest first, in address order', () => {
    const a = allocate(parseCidr('10.0.0.0/24'), [
      { name: 'dmz', hosts: 10 },
      { name: 'users', hosts: 100 },
      { name: 'p2p', hosts: 2 }
    ])
    expect(a.map((x) => `${x.name} ${cidr(x)}`)).toEqual([
      'users 10.0.0.0/25',
      'dmz 10.0.0.128/28',
      'p2p 10.0.0.144/30'
    ])
    expect(() => allocate(parseCidr('10.0.0.0/24'), [{ name: 'big', hosts: 300 }])).toThrow(
      /larger than/
    )
    expect(() =>
      allocate(parseCidr('10.0.0.0/24'), [
        { name: 'a', hosts: 120 },
        { name: 'b', hosts: 120 },
        { name: 'c', hosts: 2 }
      ])
    ).toThrow(/c \(\/30\) does not fit/)
  })

  it('splits evenly', () => {
    expect(splitEqual(parseCidr('10.0.0.0/22'), 3).map(cidr)).toEqual([
      '10.0.0.0/24',
      '10.0.1.0/24',
      '10.0.2.0/24',
      '10.0.3.0/24'
    ])
  })

  it('finds overlapping CIDRs', () => {
    const r = findOverlaps([
      '10.0.0.0/16  # vpc',
      '10.0.4.0/22',
      '192.168.0.0/24',
      '10.0.4.0/22',
      '172.16.0.0/12'
    ])
    expect(r.overlaps).toEqual([
      { a: '10.0.0.0/16', b: '10.0.4.0/22', kind: 'contains' },
      { a: '10.0.0.0/16', b: '10.0.4.0/22', kind: 'contains' },
      { a: '10.0.4.0/22', b: '10.0.4.0/22', kind: 'same' }
    ])
  })
})
