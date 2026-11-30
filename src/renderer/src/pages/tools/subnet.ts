export const toIp = (n: number): string => [24, 16, 8, 0].map((s) => (n >>> s) & 255).join('.')

export function parseIp(ip: string): number {
  const parts = ip.trim().split('.')
  if (parts.length !== 4) throw new Error('IP address must have 4 octets')
  return (
    parts.reduce((acc, p) => {
      if (!/^\d{1,3}$/.test(p) || Number(p) > 255) throw new Error(`Invalid octet: "${p}"`)
      return acc * 256 + Number(p)
    }, 0) >>> 0
  )
}

/** Accepts a prefix length ("24", "/24") or a dotted mask ("255.255.255.0"). */
export function parsePrefix(mask: string): number {
  const m = mask.trim().replace(/^\//, '')
  if (/^\d{1,2}$/.test(m)) {
    const n = Number(m)
    if (n > 32) throw new Error('Prefix must be 0–32')
    return n
  }
  const bits = parseIp(m)
  const prefix = 32 - Math.log2((~bits >>> 0) + 1)
  if (!Number.isInteger(prefix)) throw new Error('Mask bits must be contiguous')
  return prefix
}

export type Subnet = {
  ip: number
  prefix: number
  mask: number
  network: number
  broadcast: number
}

export function calculateSubnet(
  ipInput: string,
  maskInput: string
): { rows: [string, string][]; subnet: Subnet } {
  // "10.0.0.1/24" in the IP field overrides the mask field.
  const [ipPart, inlinePrefix] = ipInput.split('/')
  const ip = parseIp(ipPart)
  const prefix = parsePrefix(inlinePrefix ?? maskInput)
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0
  const network = (ip & mask) >>> 0
  const broadcast = (network | ~mask) >>> 0
  const size = 2 ** (32 - prefix)
  // /31 point-to-point links (RFC 3021) and /32 single hosts have no network/broadcast reservation.
  const [first, last, hosts] =
    prefix >= 31 ? [network, broadcast, size] : [network + 1, broadcast - 1, size - 2]
  const rows: [string, string][] = [
    ['CIDR', `${toIp(network)}/${prefix}`],
    ['Network', toIp(network)],
    ['Broadcast', prefix >= 31 ? '—' : toIp(broadcast)],
    ['First host', toIp(first)],
    ['Last host', toIp(last)],
    ['Usable hosts', hosts.toLocaleString('en-US')],
    ['Total addresses', size.toLocaleString('en-US')],
    ['Mask', toIp(mask)],
    ['Wildcard', toIp(~mask >>> 0)],
    [
      'Binary mask',
      toIp(mask)
        .split('.')
        .map((o) => Number(o).toString(2).padStart(8, '0'))
        .join('.')
    ]
  ]
  return { rows, subnet: { ip, prefix, mask, network, broadcast } }
}
