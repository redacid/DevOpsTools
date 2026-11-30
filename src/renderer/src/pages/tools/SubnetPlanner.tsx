import { useSaved } from '../../saved'
import { t } from '../../i18n'
import { useMemo } from 'react'
import {
  ActionIcon,
  Alert,
  Badge,
  Box,
  Button,
  Card,
  CopyButton,
  Group,
  NumberInput,
  SegmentedControl,
  Stack,
  Table,
  Text,
  Textarea,
  TextInput,
  Tooltip
} from '@mantine/core'
import { IconPlus, IconTrash } from '@tabler/icons-react'
import {
  allocate,
  blockEnd,
  cidr,
  findOverlaps,
  parseCidr,
  splitEqual,
  toIp,
  type Block
} from './subnet'

const COLORS = [
  'blue',
  'teal',
  'grape',
  'orange',
  'cyan',
  'pink',
  'lime',
  'indigo',
  'yellow',
  'red'
]
const usable = (b: Block): number =>
  b.prefix >= 31 ? 2 ** (32 - b.prefix) : 2 ** (32 - b.prefix) - 2

/** The base block as a bar, each allocation a coloured segment in place, gaps left empty. */
function SpaceBar({
  base,
  parts
}: {
  base: Block
  parts: (Block & { name: string })[]
}): React.JSX.Element {
  const total = 2 ** (32 - base.prefix)
  const used = parts.reduce((n, p) => n + 2 ** (32 - p.prefix), 0)
  return (
    <Stack gap={4}>
      <Box
        pos="relative"
        h={28}
        style={{
          borderRadius: 4,
          background: 'var(--mantine-color-default-border)',
          overflow: 'hidden'
        }}
      >
        {parts.map((p, i) => (
          <Tooltip key={i} label={`${p.name} · ${cidr(p)}`}>
            <Box
              pos="absolute"
              top={0}
              h="100%"
              style={{
                left: `${((p.network - base.network) / total) * 100}%`,
                width: `${(2 ** (32 - p.prefix) / total) * 100}%`,
                minWidth: 2,
                background: `var(--mantine-color-${COLORS[i % COLORS.length]}-filled)`,
                borderRight: '1px solid var(--mantine-color-body)'
              }}
            />
          </Tooltip>
        ))}
      </Box>
      <Group justify="space-between">
        <Text size="xs" ff="monospace" c="dimmed">
          {toIp(base.network)}
        </Text>
        <Text size="xs" c="dimmed">
          {used.toLocaleString('en-US')} of {total.toLocaleString('en-US')} addresses used (
          {((used / total) * 100).toFixed(1)}%)
        </Text>
        <Text size="xs" ff="monospace" c="dimmed">
          {toIp(blockEnd(base))}
        </Text>
      </Group>
    </Stack>
  )
}

export function SubnetPlanner(): React.JSX.Element {
  const [baseText, setBaseText] = useSaved('SubnetPlanner.baseText', '10.0.0.0/22')
  const [mode, setMode] = useSaved<'vlsm' | 'equal'>('SubnetPlanner.mode', 'vlsm')
  const [count, setCount] = useSaved<number | string>('SubnetPlanner.count', 4)
  const [rows, setRows] = useSaved('SubnetPlanner.rows', [
    { name: 'users', hosts: 300 },
    { name: 'servers', hosts: 100 },
    { name: 'dmz', hosts: 20 },
    { name: 'mgmt', hosts: 10 },
    { name: 'link', hosts: 2 }
  ])

  const { base, parts, error } = useMemo(() => {
    try {
      const base = parseCidr(baseText)
      const parts =
        mode === 'vlsm'
          ? allocate(
              base,
              rows.filter((r) => r.name.trim() || r.hosts)
            )
          : splitEqual(base, Number(count) || 1).map((b, i) => ({
              ...b,
              name: `subnet ${i + 1}`,
              hosts: usable(b)
            }))
      return { base, parts, error: '' }
    } catch (err) {
      return { base: undefined, parts: [], error: (err as Error).message }
    }
  }, [baseText, mode, rows, count])

  const csv = ['name,cidr,first,last,usable,requested']
    .concat(
      parts.map(
        (p) =>
          `${p.name},${cidr(p)},${toIp(p.network + (p.prefix >= 31 ? 0 : 1))},${toIp(blockEnd(p) - (p.prefix >= 31 ? 0 : 1))},${usable(p)},${p.hosts}`
      )
    )
    .join('\n')

  const setRow = (i: number, patch: Partial<{ name: string; hosts: number }>): void =>
    setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)))

  return (
    <Stack>
      <Group align="end">
        <TextInput
          label={t('Address space')}
          w={200}
          styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)' } }}
          value={baseText}
          onChange={(e) => setBaseText(e.currentTarget.value)}
        />
        <SegmentedControl
          value={mode}
          onChange={(v) => setMode(v as 'vlsm' | 'equal')}
          data={[
            { value: 'vlsm', label: t('By host count (VLSM)') },
            { value: 'equal', label: t('Equal parts') }
          ]}
        />
        {mode === 'equal' && (
          <NumberInput
            label={t('Parts')}
            w={100}
            min={1}
            max={65536}
            value={count}
            onChange={setCount}
          />
        )}
      </Group>

      {mode === 'vlsm' && (
        <Stack gap={4}>
          {rows.map((r, i) => (
            <Group key={i} gap="xs">
              <TextInput
                w={200}
                placeholder={t('name')}
                value={r.name}
                onChange={(e) => setRow(i, { name: e.currentTarget.value })}
              />
              <NumberInput
                w={140}
                min={1}
                placeholder={t('hosts')}
                suffix=" hosts"
                value={r.hosts}
                onChange={(v) => setRow(i, { hosts: Number(v) || 0 })}
              />
              <ActionIcon
                variant="subtle"
                color="red"
                onClick={() => setRows((x) => x.filter((_, j) => j !== i))}
                aria-label={t('Remove')}
              >
                <IconTrash size={16} />
              </ActionIcon>
            </Group>
          ))}
          <Group>
            <Button
              size="xs"
              variant="light"
              leftSection={<IconPlus size={14} />}
              onClick={() => setRows((x) => [...x, { name: `net${x.length + 1}`, hosts: 10 }])}
            >
              {t('Add subnet')}
            </Button>
          </Group>
        </Stack>
      )}

      {error ? (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      ) : (
        base && (
          <>
            <SpaceBar base={base} parts={parts} />
            <Card withBorder p={0}>
              <Table verticalSpacing={4} fz="sm">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>{t('Name')}</Table.Th>
                    <Table.Th>CIDR</Table.Th>
                    <Table.Th>{t('Usable range')}</Table.Th>
                    <Table.Th>{t('Usable')}</Table.Th>
                    <Table.Th>{t('Requested')}</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {parts.map((p, i) => (
                    <Table.Tr key={i}>
                      <Table.Td>
                        <Group gap={6}>
                          <Box
                            w={10}
                            h={10}
                            style={{
                              borderRadius: 2,
                              background: `var(--mantine-color-${COLORS[i % COLORS.length]}-filled)`
                            }}
                          />
                          {p.name}
                        </Group>
                      </Table.Td>
                      <Table.Td ff="monospace">{cidr(p)}</Table.Td>
                      <Table.Td ff="monospace" fz="xs">
                        {toIp(p.network + (p.prefix >= 31 ? 0 : 1))} –{' '}
                        {toIp(blockEnd(p) - (p.prefix >= 31 ? 0 : 1))}
                      </Table.Td>
                      <Table.Td>{usable(p).toLocaleString('en-US')}</Table.Td>
                      <Table.Td c="dimmed">{mode === 'vlsm' ? p.hosts : '—'}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Card>
            <Group>
              <CopyButton value={csv}>
                {({ copied, copy }) => (
                  <Button size="xs" variant="default" onClick={copy}>
                    {copied ? 'Copied' : 'Copy as CSV'}
                  </Button>
                )}
              </CopyButton>
            </Group>
          </>
        )
      )}
    </Stack>
  )
}

export function OverlapCheck(): React.JSX.Element {
  const [text, setText] = useSaved(
    'SubnetPlanner.text',
    '10.0.0.0/16   # VPC\n10.0.4.0/22   # private subnet\n10.244.0.0/16 # pod CIDR\n10.96.0.0/12  # service CIDR\n10.100.0.0/16 # peer VPC'
  )
  const { result, error } = useMemo(() => {
    try {
      return { result: findOverlaps(text.split('\n')), error: '' }
    } catch (err) {
      return { result: undefined, error: (err as Error).message }
    }
  }, [text])
  const bad = new Set(result?.overlaps.flatMap((o) => [o.a, o.b]))
  return (
    <Stack>
      <Textarea
        label={t('CIDR blocks, one per line')}
        description={t('Comments after # are ignored')}
        autosize
        minRows={5}
        maxRows={16}
        styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)' } }}
        value={text}
        onChange={(e) => setText(e.currentTarget.value)}
      />
      {error && (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      )}
      {result && (
        <>
          <Alert color={result.overlaps.length ? 'orange' : 'green'} p="xs">
            {result.overlaps.length
              ? `${result.overlaps.length} conflict${result.overlaps.length === 1 ? '' : 's'}`
              : `No overlaps among ${result.blocks.length} blocks`}
          </Alert>
          {result.overlaps.length > 0 && (
            <Card withBorder p={0}>
              <Table verticalSpacing={4} fz="sm">
                <Table.Tbody>
                  {result.overlaps.map((o, i) => (
                    <Table.Tr key={i}>
                      <Table.Td ff="monospace">{o.a}</Table.Td>
                      <Table.Td>
                        <Badge color={o.kind === 'same' ? 'red' : 'orange'} variant="light">
                          {o.kind === 'same' ? 'duplicate of' : 'contains'}
                        </Badge>
                      </Table.Td>
                      <Table.Td ff="monospace">{o.b}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Card>
          )}
          <Card withBorder p={0}>
            <Table verticalSpacing={4} fz="sm">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{t('Block')}</Table.Th>
                  <Table.Th>{t('Range')}</Table.Th>
                  <Table.Th>{t('Addresses')}</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {[...result.blocks]
                  .sort(
                    (a, b) => a.block.network - b.block.network || a.block.prefix - b.block.prefix
                  )
                  .map(({ text: t, block }, i) => (
                    <Table.Tr
                      key={i}
                      bg={bad.has(t) ? 'var(--mantine-color-orange-light)' : undefined}
                    >
                      <Table.Td ff="monospace">{t}</Table.Td>
                      <Table.Td ff="monospace" fz="xs">
                        {toIp(block.network)} – {toIp(blockEnd(block))}
                      </Table.Td>
                      <Table.Td>{(2 ** (32 - block.prefix)).toLocaleString('en-US')}</Table.Td>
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
