import { describe, expect, it, vi } from 'vitest'

vi.mock('./logger', () => ({ logger: { d: vi.fn(), i: vi.fn(), w: vi.fn(), e: vi.fn() } }))
vi.mock('./elevate', () => ({ runElevated: vi.fn() }))

const {
  compressIpv6,
  hexToIpv4,
  hexToIpv6Words,
  parseNeighbors,
  parseResolvConf,
  parseRoutes,
  parseSockets,
  parseSsProcesses
} = await import('./netinfo')

const ROUTE = `Iface\tDestination\tGateway \tFlags\tRefCnt\tUse\tMetric\tMask\t\tMTU\tWindow\tIRTT
eth0\t00000000\t0100000A\t0003\t0\t0\t100\t00000000\t0\t0\t0
eth0\t0000000A\t00000000\t0001\t0\t0\t100\t00FFFFFF\t0\t0\t0
docker0\t000011AC\t00000000\t0001\t0\t0\t0\t0000FFFF\t0\t0\t0`

const ROUTE6 = `20010db8000000000000000000000000 40 00000000000000000000000000000000 00 00000000000000000000000000000000 00000100 00000001 00000000 00000001 eth0
00000000000000000000000000000000 00 00000000000000000000000000000000 00 fe800000000000000000000000000001 00000400 00000001 00000000 00000003 eth0
00000000000000000000000000000001 80 00000000000000000000000000000000 00 00000000000000000000000000000000 00000000 00000002 00000000 80200001 lo
ff000000000000000000000000000000 08 00000000000000000000000000000000 00 00000000000000000000000000000000 00000100 00000001 00000000 00000001 eth0
00000000000000000000000000000000 00 00000000000000000000000000000000 00 00000000000000000000000000000000 ffffffff 00000001 00000000 00200200 lo`

const TCP = `  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode
   0: 00000000:0016 00000000:0000 0A 00000000:00000000 00:00000000 00000000     0        0 1001 1
   1: 0100007F:1F90 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 1002 1
   2: 0100000A:D2F0 0200000A:01BB 01 00000000:00000000 00:00000000 00000000  1000        0 1003 1`
const TCP6 = `  sl  local_address                         remote_address                        st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode
   0: 00000000000000000000000000000000:0016 00000000000000000000000000000000:0000 0A 00000000:00000000 00:00000000 00000000     0        0 1004 1`
const UDP = `  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode ref pointer drops
  1: 3500007F:0035 00000000:0000 07 00000000:00000000 00:00000000 00000000   101        0 1005 2 0 0
  2: 0100000A:C350 08080808:0035 01 00000000:00000000 00:00000000 00000000  1000        0 1006 2 0 0`

describe('address decoding', () => {
  it('decodes /proc hex addresses', () => {
    expect(hexToIpv4('0102A8C0')).toBe('192.168.2.1')
    expect(hexToIpv6Words('00000000000000000000000001000000')).toBe('::1')
    expect(hexToIpv6Words('B80D0120000000000000000001000000')).toBe('2001:db8::1')
    expect(hexToIpv6Words('0000000000000000FFFF00000100007F')).toBe('::ffff:127.0.0.1')
    expect(compressIpv6('fe800000000000000000000000000001')).toBe('fe80::1')
    expect(compressIpv6('20010db8000100000000000000000000')).toBe('2001:db8:1::')
  })
})

describe('parseRoutes', () => {
  it('reads IPv4 and IPv6 routes like ip route, without local, multicast and reject entries', () => {
    const r = parseRoutes(ROUTE, ROUTE6)
    expect(r[0]).toEqual({
      family: 4,
      destination: '0.0.0.0/0',
      gateway: '10.0.0.1',
      iface: 'eth0',
      metric: 100,
      flags: 'UG'
    })
    expect(r[1].destination).toBe('10.0.0.0/24')
    expect(r[2].destination).toBe('172.17.0.0/16')
    expect(r.filter((x) => x.family === 6)).toEqual([
      {
        family: 6,
        destination: '2001:db8::/64',
        gateway: '::',
        iface: 'eth0',
        metric: 256,
        flags: 'U'
      },
      {
        family: 6,
        destination: '::/0',
        gateway: 'fe80::1',
        iface: 'eth0',
        metric: 1024,
        flags: 'UG'
      }
    ])
  })
})

describe('parseSockets', () => {
  it('keeps listening TCP and unconnected UDP, with owners where known', () => {
    const users = new Map([
      [0, 'root'],
      [1000, 'me']
    ])
    const owners = new Map([[1002, { pid: 42, process: 'node', cmdline: 'node server.js' }]])
    const s = parseSockets({ tcp: TCP, tcp6: TCP6, udp: UDP, udp6: '' }, users, owners)
    expect(s.map((x) => `${x.proto} ${x.address}:${x.port} ${x.user} ${x.process ?? '-'}`)).toEqual(
      [
        'tcp 0.0.0.0:22 root -',
        'tcp6 :::22 root -',
        'udp 127.0.0.53:53 101 -',
        'tcp 127.0.0.1:8080 me node'
      ]
    )
  })
})

describe('small files', () => {
  it('parses neighbours and resolv.conf', () => {
    const arp = `IP address       HW type     Flags       HW address            Mask     Device
10.0.0.1         0x1         0x2         aa:bb:cc:dd:ee:ff     *        eth0
10.0.0.9         0x1         0x0         00:00:00:00:00:00     *        eth0`
    expect(parseNeighbors(arp)).toEqual([
      { ip: '10.0.0.1', mac: 'aa:bb:cc:dd:ee:ff', iface: 'eth0' }
    ])
    expect(
      parseResolvConf('# x\nnameserver 127.0.0.53\noptions edns0\nsearch corp.example lan\n')
    ).toEqual({
      nameservers: ['127.0.0.53'],
      search: ['corp.example', 'lan']
    })
  })

  it('parses ss process owners', () => {
    const out = `tcp LISTEN 0 4096 127.0.0.53%lo:53 0.0.0.0:* users:(("systemd-resolve",pid=812,fd=14))
tcp LISTEN 0 128 [::]:22 [::]:* users:(("sshd",pid=900,fd=4))
udp UNCONN 0 0 0.0.0.0:68 0.0.0.0:*`
    const m = parseSsProcesses(out)
    expect(m.get('tcp [::]:22')).toEqual({ process: 'sshd', pid: 900 })
    expect(m.get('tcp 127.0.0.53%lo:53')).toEqual({ process: 'systemd-resolve', pid: 812 })
    expect(m.size).toBe(2)
  })
})
