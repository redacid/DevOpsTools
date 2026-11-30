import { describe, expect, it } from 'vitest'
import { parseDate, span, summarise } from './whois'

const VERISIGN = `Domain Name: EXAMPLE.COM
Registrar: Some Registrar, Inc.
Creation Date: 1995-08-14T04:00:00Z
Registry Expiry Date: 2026-08-13T04:00:00Z
Name Server: A.IANA-SERVERS.NET
Name Server: B.IANA-SERVERS.NET
Domain Status: clientDeleteProhibited https://icann.org/epp#clientDeleteProhibited`

const REGISTRAR = `Domain Name: example.com
Registrar: Example Registrar LLC
Updated Date: 2024-08-14T07:01:34Z
Creation Date: 1995-08-14T04:00:00Z
Registrar Registration Expiration Date: 2026-08-13T04:00:00Z
Name Server: a.iana-servers.net
Name Server: b.iana-servers.net`

const ARIN = `NetRange:       8.8.8.0 - 8.8.8.255
CIDR:           8.8.8.0/24
NetName:        GOGL
OrgName:        Google LLC
Country:        US
RegDate:        2023-12-28`

describe('summarise', () => {
  it('prefers the most specific (last) server', () => {
    const s = summarise([
      { server: 'whois.verisign-grs.com', response: VERISIGN },
      { server: 'whois.example-registrar.com', response: REGISTRAR }
    ])
    expect(Object.fromEntries(s.text).Registrar).toBe('Example Registrar LLC')
    expect(s.dates.created).toBe(Date.UTC(1995, 7, 14, 4))
    expect(s.dates.updated).toBe(Date.UTC(2024, 7, 14, 7, 1, 34))
    expect(s.dates.expires).toBe(Date.UTC(2026, 7, 13, 4))
    expect(Object.fromEntries(s.lists)['Name servers']).toEqual([
      'a.iana-servers.net',
      'b.iana-servers.net'
    ])
  })

  it('keeps only the status code', () => {
    const s = summarise([{ server: 'x', response: VERISIGN }])
    expect(Object.fromEntries(s.lists).Status).toEqual(['clientDeleteProhibited'])
  })

  it('reads IP network records', () => {
    const t = Object.fromEntries(summarise([{ server: 'whois.arin.net', response: ARIN }]).text)
    expect(t).toMatchObject({ Network: '8.8.8.0 - 8.8.8.255', CIDR: '8.8.8.0/24', Country: 'US' })
  })
})

describe('parseDate', () => {
  it('parses registry formats', () => {
    expect(parseDate('2026.01.31')).toBe(Date.UTC(2026, 0, 31))
    expect(parseDate('garbage')).toBeUndefined()
  })
})

describe('span', () => {
  it('picks a readable unit', () => {
    expect(span(86_400_000)).toBe('1 day')
    expect(span(90 * 86_400_000)).toBe('3 months')
    expect(span(3 * 365.25 * 86_400_000)).toBe('3.0 years')
  })
})
