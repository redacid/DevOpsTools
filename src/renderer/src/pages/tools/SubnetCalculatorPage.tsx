import { useState } from 'react'
import {
  ActionIcon,
  Alert,
  Box,
  Card,
  CopyButton,
  Group,
  SimpleGrid,
  Stack,
  Table,
  Text,
  TextInput,
  Tooltip,
  UnstyledButton
} from '@mantine/core'
import { IconCheck, IconCopy } from '@tabler/icons-react'

const toIp = (n: number): string => [24, 16, 8, 0].map((s) => (n >>> s) & 255).join('.')

function parseIp(ip: string): number {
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
function parsePrefix(mask: string): number {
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

type Subnet = { ip: number; prefix: number; mask: number; network: number; broadcast: number }

function calculateSubnet(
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

const NET = 'var(--mantine-color-blue-filled)'
const HOST = 'var(--mantine-color-teal-filled)'
const RESERVED = 'var(--mantine-color-gray-6)'

/** 32 bits in four octets; network bits blue, host bits teal. */
function BitRow({
  label,
  value,
  prefix
}: {
  label: string
  value: number
  prefix: number
}): React.JSX.Element {
  return (
    <Group gap="sm" wrap="nowrap" align="end">
      <Text size="xs" c="dimmed" w={34}>
        {label}
      </Text>
      {[0, 1, 2, 3].map((o) => (
        <Stack key={o} gap={2} align="center">
          <Text size="xs" ff="monospace">
            {(value >>> (24 - o * 8)) & 255}
          </Text>
          <Group gap={1} wrap="nowrap">
            {Array.from({ length: 8 }, (_, k) => {
              const bit = o * 8 + k
              return (
                <Box
                  key={k}
                  w={14}
                  h={18}
                  ta="center"
                  ff="monospace"
                  fz={11}
                  c="white"
                  style={{
                    lineHeight: '18px',
                    borderRadius: 2,
                    background: bit < prefix ? NET : HOST,
                    opacity: (value >>> (31 - bit)) & 1 ? 1 : 0.45
                  }}
                >
                  {(value >>> (31 - bit)) & 1}
                </Box>
              )
            })}
          </Group>
        </Stack>
      ))}
    </Group>
  )
}

function Legend({ color, label }: { color: string; label: string }): React.JSX.Element {
  return (
    <Group gap={6}>
      <Box w={12} h={12} style={{ background: color, borderRadius: 2 }} />
      <Text size="xs">{label}</Text>
    </Group>
  )
}

function SubnetView({
  s,
  onPick
}: {
  s: Subnet
  onPick: (network: number) => void
}): React.JSX.Element {
  const size = 2 ** (32 - s.prefix)
  const reserved = s.prefix < 31
  const pos = size === 1 ? 50 : ((s.ip - s.network) / (size - 1)) * 100
  // The enclosing block a few bits up, split into subnets of this size.
  const up = Math.min(s.prefix, 4)
  const parentMask = s.prefix - up === 0 ? 0 : (0xffffffff << (32 - (s.prefix - up))) >>> 0
  const parent = (s.network & parentMask) >>> 0
  const siblings = Array.from({ length: 2 ** up }, (_, i) => parent + i * size)

  return (
    <Card withBorder p="sm">
      <Stack gap="md">
        <Stack gap={6}>
          <BitRow label="IP" value={s.ip} prefix={s.prefix} />
          <BitRow label="Mask" value={s.mask} prefix={s.prefix} />
          <Group gap="md">
            <Legend color={NET} label={`Network · ${s.prefix} bits`} />
            <Legend color={HOST} label={`Host · ${32 - s.prefix} bits`} />
          </Group>
        </Stack>

        <Stack gap={4}>
          <Text size="xs" c="dimmed">
            Address range
          </Text>
          <Box pos="relative" h={16}>
            <Group gap={0} h={16} wrap="nowrap" style={{ borderRadius: 3, overflow: 'hidden' }}>
              {reserved && <Box w={8} h="100%" style={{ background: RESERVED }} />}
              <Box h="100%" style={{ flex: 1, background: HOST, opacity: 0.7 }} />
              {reserved && <Box w={8} h="100%" style={{ background: RESERVED }} />}
            </Group>
            <Tooltip label={`${toIp(s.ip)} · #${(s.ip - s.network).toLocaleString('en-US')}`}>
              <Box
                pos="absolute"
                top={-4}
                w={4}
                h={24}
                style={{
                  left: `calc(${pos}% - 2px)`,
                  background: 'var(--mantine-color-orange-filled)',
                  borderRadius: 2
                }}
              />
            </Tooltip>
          </Box>
          <Group justify="space-between" ff="monospace" fz="xs">
            <Text inherit>{toIp(s.network)}</Text>
            <Text inherit c="orange">
              {toIp(s.ip)}
            </Text>
            <Text inherit>{toIp(s.broadcast)}</Text>
          </Group>
          {reserved && (
            <Group gap="md">
              <Legend color={RESERVED} label="Network / broadcast" />
              <Legend color={HOST} label="Usable hosts" />
            </Group>
          )}
        </Stack>

        {up > 0 && (
          <Stack gap={4}>
            <Text size="xs" c="dimmed">
              {toIp(parent)}/{s.prefix - up} split into /{s.prefix} subnets · click to select
            </Text>
            <SimpleGrid cols={Math.min(4, siblings.length)} spacing={4} verticalSpacing={4}>
              {siblings.map((n) => {
                const current = n === s.network
                return (
                  <UnstyledButton
                    key={n}
                    onClick={() => onPick(n)}
                    p={4}
                    ta="center"
                    ff="monospace"
                    fz="xs"
                    style={{
                      borderRadius: 4,
                      border: `1px solid ${current ? NET : 'var(--mantine-color-default-border)'}`,
                      background: current ? 'var(--mantine-color-blue-light)' : undefined
                    }}
                  >
                    {toIp(n)}/{s.prefix}
                  </UnstyledButton>
                )
              })}
            </SimpleGrid>
          </Stack>
        )}
      </Stack>
    </Card>
  )
}

export default function SubnetCalculatorPage(): React.JSX.Element {
  const [ip, setIp] = useState('192.168.1.1')
  const [mask, setMask] = useState('24')

  let rows: [string, string][] = []
  let subnet: Subnet | undefined
  let error = ''
  try {
    ;({ rows, subnet } = calculateSubnet(ip, mask))
  } catch (err) {
    error = (err as Error).message
  }

  return (
    <Stack maw={720}>
      <SimpleGrid cols={2}>
        <TextInput
          label="IP address"
          description="Also accepts 10.0.0.1/24"
          value={ip}
          onChange={(e) => setIp(e.currentTarget.value)}
        />
        <TextInput
          label="Mask"
          description="Prefix (24) or dotted (255.255.255.0)"
          value={mask}
          disabled={ip.includes('/')}
          onChange={(e) => setMask(e.currentTarget.value)}
        />
      </SimpleGrid>
      {error ? (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      ) : (
        <>
          {subnet && (
            <SubnetView
              s={subnet}
              onPick={(n) => setIp(ip.includes('/') ? `${toIp(n)}/${subnet!.prefix}` : toIp(n))}
            />
          )}
          <Card withBorder p={0}>
            <Table>
              <Table.Tbody>
                {rows.map(([label, value]) => (
                  <Table.Tr key={label}>
                    <Table.Td c="dimmed" w="35%">
                      {label}
                    </Table.Td>
                    <Table.Td ff="monospace" style={{ userSelect: 'text' }}>
                      <Group justify="space-between" wrap="nowrap">
                        {value}
                        <CopyButton value={value}>
                          {({ copied, copy }) => (
                            <Tooltip label={copied ? 'Copied' : 'Copy'}>
                              <ActionIcon variant="subtle" size="sm" onClick={copy}>
                                {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
                              </ActionIcon>
                            </Tooltip>
                          )}
                        </CopyButton>
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Card>
        </>
      )}
    </Stack>
  )
}
