import { useSaved } from '../../saved'
import { t } from '../../i18n'
import { useState } from 'react'
import {
  ActionIcon,
  Alert,
  Badge,
  CopyButton,
  Button,
  Card,
  Chip,
  Group,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip
} from '@mantine/core'
import { IconArrowsShuffle, IconCheck, IconCopy, IconSearch } from '@tabler/icons-react'
import { parseTxt, sortTxt } from './txt'
import type { DnsAnswer, DnsType } from '../../../../shared/types'
import { ipcError } from '../../ipcError'

const TYPES: DnsType[] = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SOA', 'CAA', 'SRV', 'PTR']
const DEFAULT_TYPES: DnsType[] = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SOA', 'CAA']

const TYPE_COLOR: Record<DnsType, string> = {
  A: 'blue',
  AAAA: 'indigo',
  CNAME: 'cyan',
  MX: 'orange',
  TXT: 'grape',
  NS: 'teal',
  SOA: 'gray',
  CAA: 'green',
  SRV: 'pink',
  PTR: 'yellow'
}

const RESOLVERS = [
  { value: '', label: t('System resolver') },
  { value: '1.1.1.1', label: 'Cloudflare · 1.1.1.1' },
  { value: '8.8.8.8', label: 'Google · 8.8.8.8' },
  { value: '9.9.9.9', label: 'Quad9 · 9.9.9.9' },
  { value: '208.67.222.222', label: 'OpenDNS · 208.67.222.222' },
  { value: 'custom', label: t('Custom…') }
]

const STATUS_TEXT: Record<DnsAnswer['status'], string> = {
  ok: '',
  empty: 'No records',
  nxdomain: 'Name does not exist (NXDOMAIN)',
  error: 'Query failed'
}

const fmtTtl = (s: number): string =>
  s >= 86400
    ? `${Math.round(s / 86400)}d`
    : s >= 3600
      ? `${Math.round(s / 3600)}h`
      : s >= 60
        ? `${Math.round(s / 60)}m`
        : `${s}s`

function TtlBadge({ ttl }: { ttl?: number }): React.JSX.Element | null {
  if (ttl === undefined) return null
  return (
    <Tooltip label={`TTL ${ttl} s`}>
      <Badge size="xs" variant="default">
        {fmtTtl(ttl)}
      </Badge>
    </Tooltip>
  )
}

/** One long line, cut with an ellipsis; click shows it whole. */
function LongValue({ text }: { text: string }): React.JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <Text
      size="sm"
      ff="monospace"
      title={open ? undefined : text}
      onClick={() => setOpen((o) => !o)}
      style={{
        cursor: 'pointer',
        userSelect: 'text',
        ...(open
          ? { wordBreak: 'break-all' }
          : { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' })
      }}
    >
      {text}
    </Text>
  )
}

/** TXT records as a table: what each record is, then its value; SPF and DMARC split into terms. */
function TxtRows({ a }: { a: DnsAnswer }): React.JSX.Element {
  const rows = sortTxt(a.records.map((r) => ({ ...parseTxt(r.value), raw: r.value, ttl: r.ttl })))
  return (
    <Table verticalSpacing={4} horizontalSpacing="xs" style={{ tableLayout: 'fixed' }}>
      <Table.Tbody>
        {rows.map((r, i) => (
          <Table.Tr key={i}>
            <Table.Td w={210} style={{ verticalAlign: 'top' }}>
              {r.kind && (
                <Text
                  size="sm"
                  fw={r.parts ? 700 : 500}
                  c={r.parts ? 'grape' : undefined}
                  truncate="end"
                  title={r.kind}
                >
                  {r.kind}
                </Text>
              )}
            </Table.Td>
            <Table.Td style={{ verticalAlign: 'top' }}>
              {r.parts ? (
                <Group gap={4}>
                  {r.parts.map((p, j) => (
                    <Badge key={j} variant="default" tt="none" ff="monospace" fw={400} size="md">
                      {p}
                    </Badge>
                  ))}
                </Group>
              ) : (
                <LongValue text={r.value} />
              )}
            </Table.Td>
            <Table.Td w={70} style={{ verticalAlign: 'top' }}>
              <Group gap={4} wrap="nowrap" justify="end">
                <TtlBadge ttl={r.ttl} />
                <CopyButton value={r.raw}>
                  {({ copied, copy }) => (
                    <ActionIcon size="xs" variant="subtle" onClick={copy} title={t('Copy')}>
                      {copied ? <IconCheck size={12} /> : <IconCopy size={12} />}
                    </ActionIcon>
                  )}
                </CopyButton>
              </Group>
            </Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  )
}

function AnswerCard({ a }: { a: DnsAnswer }): React.JSX.Element {
  const wide = a.type === 'TXT' && a.status === 'ok'
  return (
    <Card
      withBorder
      p="sm"
      opacity={a.status === 'ok' ? 1 : 0.6}
      style={wide ? { gridColumn: '1 / -1' } : undefined}
    >
      <Group justify="space-between" mb={6}>
        <Badge color={TYPE_COLOR[a.type]} variant="light" size="lg" radius="sm">
          {a.type}
        </Badge>
        <Text size="xs" c="dimmed">
          {a.ms} ms
        </Text>
      </Group>
      {wide ? (
        <TxtRows a={a} />
      ) : a.status === 'ok' ? (
        <Stack gap={4}>
          {a.records.map((r, i) => (
            <Group key={i} gap={6} wrap="nowrap" align="start">
              <Text
                size="sm"
                ff="monospace"
                style={{ flex: 1, wordBreak: 'break-all', userSelect: 'text' }}
              >
                {r.value}
              </Text>
              <TtlBadge ttl={r.ttl} />
            </Group>
          ))}
        </Stack>
      ) : (
        <Text size="sm" c={a.status === 'error' ? 'red' : 'dimmed'}>
          {STATUS_TEXT[a.status]}
          {a.error ? `: ${a.error}` : ''}
        </Text>
      )}
    </Card>
  )
}

type Comparison = { resolver: string; answer?: DnsAnswer; error?: string }[]

/** Same query against several public resolvers; answers that differ from the most common one stand out. */
function CompareTable({ rows }: { rows: Comparison }): React.JSX.Element {
  const key = (r: Comparison[number]): string =>
    r.answer?.status === 'ok'
      ? r.answer.records
          .map((x) => x.value)
          .sort()
          .join(' ')
      : (r.answer?.status ?? 'error')
  const counts = new Map<string, number>()
  rows.forEach((r) => counts.set(key(r), (counts.get(key(r)) ?? 0) + 1))
  const common = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0]
  return (
    <Card withBorder p={0}>
      <Table verticalSpacing={4} fz="sm">
        <Table.Thead>
          <Table.Tr>
            <Table.Th w={220}>{t('Resolver')}</Table.Th>
            <Table.Th>{t('Answer')}</Table.Th>
            <Table.Th w={70}>{t('Time')}</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((r) => {
            const differs = counts.size > 1 && key(r) !== common
            return (
              <Table.Tr
                key={r.resolver}
                bg={differs ? 'var(--mantine-color-orange-light)' : undefined}
              >
                <Table.Td>
                  {RESOLVERS.find((x) => x.value === r.resolver)?.label ?? r.resolver}
                </Table.Td>
                <Table.Td ff="monospace" style={{ wordBreak: 'break-all' }}>
                  {r.error
                    ? r.error
                    : r.answer?.status === 'ok'
                      ? r.answer.records.map((x) => x.value).join(', ')
                      : STATUS_TEXT[r.answer!.status]}
                </Table.Td>
                <Table.Td c="dimmed">{r.answer ? `${r.answer.ms} ms` : ''}</Table.Td>
              </Table.Tr>
            )
          })}
        </Table.Tbody>
      </Table>
    </Card>
  )
}

export default function DnsPage(): React.JSX.Element {
  const [name, setName] = useSaved('Dns.name', 'github.com')
  const [types, setTypes] = useSaved<string[]>('Dns.types', DEFAULT_TYPES)
  const [resolver, setResolver] = useSaved<string | null>('Dns.resolver', '')
  const [custom, setCustom] = useSaved('Dns.custom', '')
  const [busy, setBusy] = useState<'lookup' | 'compare'>()
  const [error, setError] = useState<string>()
  const [answers, setAnswers] = useState<DnsAnswer[]>()
  const [compareType, setCompareType] = useSaved<DnsType>('Dns.compareType', 'A')
  const [comparison, setComparison] = useState<Comparison>()

  const server = resolver === 'custom' ? custom : (resolver ?? '')

  const lookup = async (): Promise<void> => {
    setBusy('lookup')
    setError(undefined)
    try {
      const order = TYPES.filter((t) => types.includes(t))
      setAnswers(await window.api.dns.lookup(name, order, server))
    } catch (err) {
      setError(ipcError(err))
      setAnswers(undefined)
    } finally {
      setBusy(undefined)
    }
  }

  const compare = async (): Promise<void> => {
    setBusy('compare')
    setError(undefined)
    const servers = RESOLVERS.filter((r) => r.value !== 'custom').map((r) => r.value)
    setComparison(
      await Promise.all(
        servers.map(async (s) => {
          try {
            const [answer] = await window.api.dns.lookup(name, [compareType], s)
            return { resolver: s, answer }
          } catch (err) {
            return { resolver: s, error: ipcError(err) }
          }
        })
      )
    )
    setBusy(undefined)
  }

  return (
    <Stack maw={1100}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          lookup()
        }}
      >
        <Stack gap="sm">
          <Group align="end">
            <TextInput
              label={t('Name or IP')}
              description={t('An IP looks up PTR (reverse)')}
              w={320}
              value={name}
              onChange={(e) => {
                const v = e.currentTarget.value
                setName(v)
                // An IP only has a reverse record worth asking for.
                if (/^[\d.]+$|:/.test(v.trim()) && v.trim()) setTypes(['PTR'])
              }}
            />
            <Select
              label={t('Resolver')}
              w={240}
              data={RESOLVERS}
              value={resolver}
              onChange={setResolver}
              allowDeselect={false}
            />
            {resolver === 'custom' && (
              <TextInput
                label={t('Server')}
                placeholder={t('10.0.0.2 or 10.0.0.2:5353')}
                w={200}
                value={custom}
                onChange={(e) => setCustom(e.currentTarget.value)}
              />
            )}
            <Button
              type="submit"
              loading={busy === 'lookup'}
              disabled={!types.length}
              leftSection={<IconSearch size={16} />}
            >
              {t('Lookup')}
            </Button>
          </Group>
          <Chip.Group multiple value={types} onChange={setTypes}>
            <Group gap={6}>
              {TYPES.map((t) => (
                <Chip key={t} value={t} size="xs" color={TYPE_COLOR[t]}>
                  {t}
                </Chip>
              ))}
            </Group>
          </Chip.Group>
        </Stack>
      </form>

      {error && (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      )}

      {answers && (
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
          {answers.map((a) => (
            <AnswerCard key={a.type} a={a} />
          ))}
        </SimpleGrid>
      )}

      <Card withBorder p="sm">
        <Group justify="space-between" mb="xs">
          <Title order={6}>{t('Compare resolvers')}</Title>
          <Group gap="xs">
            <Select
              size="xs"
              w={100}
              data={TYPES}
              value={compareType}
              onChange={(v) => v && setCompareType(v as DnsType)}
              allowDeselect={false}
            />
            <Button
              size="xs"
              variant="light"
              loading={busy === 'compare'}
              leftSection={<IconArrowsShuffle size={14} />}
              onClick={compare}
            >
              {t('Compare')}
            </Button>
          </Group>
        </Group>
        <Text size="xs" c="dimmed" mb={comparison ? 'xs' : 0}>
          Asks the same question to several public resolvers, e.g. to see whether a change has
          propagated. Answers that differ from the majority are highlighted.
        </Text>
        {comparison && <CompareTable rows={comparison} />}
      </Card>
    </Stack>
  )
}
