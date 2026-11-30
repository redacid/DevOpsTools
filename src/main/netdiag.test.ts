import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ BrowserWindow: { getAllWindows: () => [] } }))
vi.mock('./logger', () => ({ logger: { d: vi.fn(), i: vi.fn(), w: vi.fn(), e: vi.fn() } }))
vi.mock('./sysinfo', () => ({ commandExists: () => true }))
const { parsePingLine, parseTraceLine, startPing } = await import('./netdiag')

describe('parsePingLine', () => {
  it('reads replies and losses', () => {
    expect(parsePingLine('64 bytes from 1.1.1.1: icmp_seq=3 ttl=57 time=9.81 ms')).toEqual({
      seq: 3,
      ttl: 57,
      rtt: 9.81,
      from: '1.1.1.1'
    })
    expect(
      parsePingLine('64 bytes from 2606:4700::1111: icmp_seq=1 ttl=58 time=10.2 ms')?.rtt
    ).toBe(10.2)
    expect(parsePingLine('no answer yet for icmp_seq=4')).toEqual({ seq: 4 })
    expect(parsePingLine('PING 1.1.1.1 (1.1.1.1) 56(84) bytes of data.')).toBeUndefined()
  })
})

describe('parseTraceLine', () => {
  it('reads hops, timeouts and balanced routes', () => {
    expect(parseTraceLine(' 1  192.168.2.1  0.786 ms  0.691 ms  0.512 ms')).toEqual({
      hop: 1,
      hosts: ['192.168.2.1'],
      rtts: [0.786, 0.691, 0.512]
    })
    expect(parseTraceLine(' 5  * * *')).toEqual({
      hop: 5,
      hosts: [],
      rtts: [undefined, undefined, undefined]
    })
    expect(parseTraceLine(' 7  10.0.0.1  2.0 ms 10.0.0.2  1.9 ms *')).toEqual({
      hop: 7,
      hosts: ['10.0.0.1', '10.0.0.2'],
      rtts: [2, 1.9, undefined]
    })
    expect(parseTraceLine('  2   212.0.0.250  1.446ms  1.699ms  *')).toEqual({
      hop: 2,
      hosts: ['212.0.0.250'],
      rtts: [1.446, 1.699, undefined]
    })
    expect(parseTraceLine('traceroute to 1.1.1.1 (1.1.1.1), 30 hops max')).toBeUndefined()
  })
})

describe('startPing', () => {
  it('refuses anything that is not a host', () => {
    expect(() => startPing('-f 1.1.1.1', 1, 1)).toThrow(/not a host/)
    expect(() => startPing('a;rm', 1, 1)).toThrow(/not a host/)
  })
})
