import { useSaved } from '../../saved'
import { t } from '../../i18n'
import {
  ActionIcon,
  Alert,
  Box,
  Card,
  CopyButton,
  Group,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Table,
  Text,
  TextInput,
  Tooltip,
  UnstyledButton
} from '@mantine/core'
import { IconCheck, IconCopy } from '@tabler/icons-react'
import { OverlapCheck, SubnetPlanner } from './SubnetPlanner'
import { calculateSubnet, Subnet, toIp } from './subnet'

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
          <BitRow label={t('Mask')} value={s.mask} prefix={s.prefix} />
          <Group gap="md">
            <Legend color={NET} label={`Network · ${s.prefix} bits`} />
            <Legend color={HOST} label={`Host · ${32 - s.prefix} bits`} />
          </Group>
        </Stack>

        <Stack gap={4}>
          <Text size="xs" c="dimmed">
            {t('Address range')}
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
              <Legend color={RESERVED} label={t('Network / broadcast')} />
              <Legend color={HOST} label={t('Usable hosts')} />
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

function Calculator(): React.JSX.Element {
  const [ip, setIp] = useSaved('SubnetCalculator.ip', '192.168.1.1')
  const [mask, setMask] = useSaved('SubnetCalculator.mask', '24')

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
          label={t('IP address')}
          description={t('Also accepts 10.0.0.1/24')}
          value={ip}
          onChange={(e) => setIp(e.currentTarget.value)}
        />
        <TextInput
          label={t('Mask')}
          description={t('Prefix (24) or dotted (255.255.255.0)')}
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
                      {t(label)}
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

export default function SubnetCalculatorPage(): React.JSX.Element {
  const [view, setView] = useSaved('SubnetCalculator.view', 'calc')
  return (
    <Stack maw={1000}>
      <SegmentedControl
        w={420}
        value={view}
        onChange={setView}
        data={[
          { value: 'calc', label: t('Calculator') },
          { value: 'plan', label: t('Planner') },
          { value: 'overlap', label: t('Overlaps') }
        ]}
      />
      {view === 'calc' && <Calculator />}
      {view === 'plan' && <SubnetPlanner />}
      {view === 'overlap' && <OverlapCheck />}
    </Stack>
  )
}
