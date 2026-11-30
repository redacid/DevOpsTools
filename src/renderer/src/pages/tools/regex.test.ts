import { describe, expect, it } from 'vitest'
import { findMatches, generateRegex } from './regex'

// pos: must all match as full lines; neg: plausible lines that should NOT match
const CASES: { name: string; pos: string[]; neg: string[]; unseen?: string[] }[] = [
  {
    name: 'app log',
    pos: [
      '2025-11-30T10:15:02Z INFO  web-01 GET /api/users 200 12ms',
      '2025-11-30T10:15:03Z WARN  web-02 GET /api/orders 429 3ms',
      '2025-11-30T10:15:07Z ERROR api-01 POST /api/pay 500 840ms'
    ],
    neg: ['hello world', '2025-11-30T10:15:07Z ERROR api-01 POST /v2/pay 500 840ms'],
    unseen: ['2025-12-01T08:00:00Z INFO  db-03 GET /api/items 201 7ms']
  },
  {
    name: 'order ids',
    pos: ['ORD-2024-001', 'ORD-2025-1234', 'ORD-2023-77'],
    neg: ['INV-2024-001', 'ORD-24-001'],
    unseen: ['ORD-2026-5']
  },
  {
    name: 'hostnames',
    pos: ['web-01.prod', 'api-12.prod', 'db-3.stage'],
    neg: ['web01prod', 'web-01'],
    unseen: ['cache-7.prod']
  },
  {
    name: 'key=value',
    pos: ['timeout=30', 'retries=5', 'mode=fast'],
    neg: ['timeout: 30', '=30'],
    unseen: ['port=8080']
  },
  {
    name: 'emails in text',
    pos: ['user alice@example.com logged in', 'user bob.smith@corp.io logged in'],
    neg: ['user alice logged in', 'admin alice@example.com logged in'],
    unseen: ['user carol@mail.example.org logged in']
  },
  {
    name: 'nginx access',
    pos: [
      '192.168.1.10 - - [30/Nov/2025:10:15:02 +0000] "GET /index.html HTTP/1.1" 200 512',
      '10.0.0.7 - - [30/Nov/2025:10:16:44 +0000] "POST /api/login HTTP/1.1" 401 89'
    ],
    neg: ['192.168.1.10 GET /index.html'],
    unseen: ['172.16.0.1 - - [01/Dec/2025:00:00:01 +0000] "GET /api/items HTTP/1.1" 304 0']
  },
  {
    name: 'k8s pods',
    pos: [
      'nginx-7d4b9c8f6-abcde   1/1   Running   0   5d',
      'redis-5f6c7b8d9-xyz12   1/1   Running   2   12h',
      'api-6b7c8d9e0f-q1w2e   0/1   CrashLoopBackOff   14   3h'
    ],
    neg: ['nginx Running'],
    unseen: ['web-5c6d7e8f9-zz9yy   2/2   Running   0   40m']
  },
  {
    name: 'uuids',
    pos: ['id=3f2504e0-4f89-11d3-9a0c-0305e82c3301', 'id=6ba7b810-9dad-11d1-80b4-00c04fd430c8'],
    neg: ['id=12345'],
    unseen: ['id=123e4567-e89b-12d3-a456-426614174000']
  },
  {
    name: 'versions',
    pos: ['helm v3.14.2', 'kubectl v1.30.1', 'terraform v1.9.0'],
    neg: ['helm latest'],
    unseen: ['k9s v0.32.5']
  },
  { name: 'single id', pos: ['INC0012345'], neg: ['INC12', 'REQ0012345'], unseen: ['INC0099999'] },
  {
    name: 'csv rows',
    pos: ['alice,30,admin', 'bob,25,user', 'carol,41,user'],
    neg: ['alice;30;admin'],
    unseen: ['dave,19,guest']
  },
  {
    name: 'cyrillic',
    pos: ['Користувач Іван увійшов', 'Користувач Олена увійшла'],
    neg: ['User Ivan logged in'],
    unseen: ['Користувач Марія увійшла']
  },
  {
    name: 'decimals',
    pos: ['cpu=12.5%', 'cpu=3%', 'cpu=100%'],
    neg: ['cpu=high'],
    unseen: ['cpu=0.25%']
  }
]

/** Generated pattern, anchored to a whole line. */
function lineRegex(lines: string[], capture = false): RegExp {
  const g = generateRegex(lines.join('\n'), { capture })!
  const source = g.flags.includes('m') ? g.source : `^(?:${g.source})$`
  return new RegExp(source, g.flags.replace('g', ''))
}

describe('generateRegex', () => {
  it.each(CASES)('$name', ({ pos, neg, unseen }) => {
    const re = lineRegex(pos)
    for (const l of pos) expect(l).toMatch(re)
    for (const l of neg) expect(l).not.toMatch(re)
    for (const l of unseen ?? []) expect(l).toMatch(re)
  })

  it('keeps constants literal and turns small value sets into alternations', () => {
    expect(generateRegex('ORD-2024-001\nORD-2025-1234')!.source).toBe('^ORD-\\d{4}-\\d+$')
    expect(generateRegex('INC0012345')!.source).toBe('INC\\d{7}')
  })

  it('wraps varying fields in groups with capture', () => {
    const re = lineRegex(CASES[0].pos, true)
    const m = CASES[0].pos[2].match(re)!
    expect(m.slice(1)).toContain('ERROR')
    expect(m.slice(1)).toContain('POST')
  })

  it('returns undefined for empty input', () => {
    expect(generateRegex('   \n ')).toBeUndefined()
  })
})

describe('findMatches', () => {
  it('lists matches with named and numbered groups', () => {
    const m = findMatches(/(?<k>\w+)=(\d+)/g, 'a=1 b=22')
    expect(m.map((x) => x.value)).toEqual(['a=1', 'b=22'])
    expect(m[1].groups).toEqual(expect.arrayContaining([expect.objectContaining({ value: 'b' })]))
  })

  it('does not loop on empty matches', () => {
    expect(findMatches(/x*/g, 'abc').length).toBeLessThanOrEqual(4)
  })
})
