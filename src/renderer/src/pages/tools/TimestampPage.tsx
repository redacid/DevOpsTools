import { useSaved } from '../../saved'
import { t } from '../../i18n'
import { useEffect, useMemo, useState } from 'react'
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  CopyButton,
  Group,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip
} from '@mantine/core'
import { IconCheck, IconClock, IconCopy, IconX } from '@tabler/icons-react'
import { span } from '../../time'
import {
  dayOfYear,
  fromPickerValue,
  inZone,
  isoWeek,
  parseTime,
  toPickerValue,
  UNIT_LABEL
} from './timestamp'

const LOCAL_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone
const DEFAULT_ZONES = ['UTC', 'Europe/Kyiv', 'Europe/London', 'America/New_York', 'Asia/Tokyo']
const ALL_ZONES = Intl.supportedValuesOf('timeZone')

// Quick shifts of the current value, in seconds.
const SHIFTS: [string, number][] = [
  ['−1 day', -86400],
  ['−1 h', -3600],
  ['+1 h', 3600],
  ['+1 day', 86400],
  ['+7 days', 7 * 86400]
]

function Copy({ value }: { value: string }): React.JSX.Element {
  return (
    <CopyButton value={value}>
      {({ copied, copy }) => (
        <Tooltip label={copied ? 'Copied' : 'Copy'}>
          <ActionIcon variant="subtle" size="sm" onClick={copy}>
            {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
          </ActionIcon>
        </Tooltip>
      )}
    </CopyButton>
  )
}

/** Live clock: current epoch in the units people paste most. */
function NowCard({ now, onUse }: { now: number; onUse: (v: string) => void }): React.JSX.Element {
  const rows: [string, string][] = [
    ['seconds', String(Math.floor(now / 1000))],
    ['milliseconds', String(now)],
    ['ISO 8601', new Date(now).toISOString().replace(/\.\d+Z$/, 'Z')]
  ]
  return (
    <Card withBorder p="sm">
      <Group gap="xs" mb={6}>
        <IconClock size={18} />
        <Title order={6}>{t('Now')}</Title>
      </Group>
      <SimpleGrid cols={3} spacing="xs">
        {rows.map(([label, value]) => (
          <Stack key={label} gap={0}>
            <Text size="xs" c="dimmed">
              {label}
            </Text>
            <Group gap={4} wrap="nowrap">
              <Text
                ff="monospace"
                fw={600}
                size="lg"
                style={{ cursor: 'pointer' }}
                onClick={() => onUse(value)}
                title={t('Use as input')}
              >
                {value}
              </Text>
              <Copy value={value} />
            </Group>
          </Stack>
        ))}
      </SimpleGrid>
    </Card>
  )
}

export default function TimestampPage(): React.JSX.Element {
  const [input, setInput] = useState('1764497702')
  const [zones, setZones] = useSaved('Timestamp.zones', DEFAULT_ZONES)
  const [pickUtc, setPickUtc] = useSaved('Timestamp.pickerZone', 'local')
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const { parsed, error } = useMemo(() => {
    try {
      return { parsed: parseTime(input), error: '' }
    } catch (err) {
      return { parsed: undefined, error: (err as Error).message }
    }
  }, [input])

  const ms = parsed?.ms
  const valid = ms !== undefined && Number.isFinite(new Date(ms).getTime())
  const rows: [string, string][] = valid
    ? [
        ['Unix seconds', String(Math.floor(ms / 1000))],
        ['Unix milliseconds', String(Math.floor(ms))],
        ['ISO 8601 (UTC)', new Date(ms).toISOString()],
        ['RFC 2822', new Date(ms).toUTCString()],
        [`Local (${LOCAL_ZONE})`, inZone(ms, LOCAL_ZONE)],
        ['ISO week', `${isoWeek(ms).year}-W${String(isoWeek(ms).week).padStart(2, '0')}`],
        ['Day of year', String(dayOfYear(ms))]
      ]
    : []

  return (
    <Stack maw={1000}>
      <NowCard now={now} onUse={setInput} />

      <Group align="end">
        <TextInput
          label={t('Timestamp or date')}
          description={t('Epoch in s, ms, µs or ns (detected by size), ISO 8601 or RFC 2822')}
          w={420}
          styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)', fontSize: 16 } }}
          value={input}
          onChange={(e) => setInput(e.currentTarget.value)}
          error={!!error}
        />
        <Button variant="light" onClick={() => setInput(String(Math.floor(Date.now() / 1000)))}>
          {t('Now')}
        </Button>
      </Group>

      <Group align="end">
        <TextInput
          type="datetime-local"
          label={t('Pick date & time')}
          w={260}
          step={1}
          value={valid ? toPickerValue(ms, pickUtc === 'utc') : ''}
          onChange={(e) => {
            const picked = fromPickerValue(e.currentTarget.value, pickUtc === 'utc')
            if (picked !== undefined) setInput(String(Math.floor(picked / 1000)))
          }}
        />
        <SegmentedControl
          value={pickUtc}
          onChange={setPickUtc}
          data={[
            { value: 'local', label: t('Local time') },
            { value: 'utc', label: 'UTC' }
          ]}
        />
        <Group gap={4} pb={6}>
          {SHIFTS.map(([label, sec]) => (
            <Badge
              key={label}
              variant="light"
              tt="none"
              style={{ cursor: valid ? 'pointer' : undefined }}
              onClick={() => valid && setInput(String(Math.floor(ms / 1000) + sec))}
            >
              {label}
            </Badge>
          ))}
        </Group>
      </Group>

      {error ? (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      ) : !valid ? (
        <Alert color="red" p="xs">
          {t('Out of the range JavaScript dates can show (±275,000 years)')}
        </Alert>
      ) : (
        <>
          <Group gap="xs">
            <Badge variant="light">Read as {UNIT_LABEL[parsed!.unit]}</Badge>
            <Badge variant="light" color={ms > now ? 'blue' : 'gray'}>
              {ms > now ? `in ${span(ms - now)}` : `${span(now - ms)} ago`}
            </Badge>
          </Group>

          <Card withBorder p={0}>
            <Table verticalSpacing={4}>
              <Table.Tbody>
                {rows.map(([k, v]) => (
                  <Table.Tr key={k}>
                    <Table.Td c="dimmed" w={220}>
                      {k}
                    </Table.Td>
                    <Table.Td ff="monospace" style={{ userSelect: 'text' }}>
                      {v}
                    </Table.Td>
                    <Table.Td w={40}>
                      <Copy value={v} />
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Card>

          <Card withBorder p="sm">
            <Group justify="space-between" mb="xs">
              <Title order={6}>{t('Time zones')}</Title>
              <Select
                size="xs"
                w={240}
                placeholder={t('Add a time zone')}
                searchable
                data={ALL_ZONES.filter((z) => !zones.includes(z))}
                value={null}
                onChange={(z) => z && setZones((cur) => [...cur, z])}
              />
            </Group>
            <Table verticalSpacing={4}>
              <Table.Tbody>
                {zones.map((z) => (
                  <Table.Tr key={z}>
                    <Table.Td w={220}>{z}</Table.Td>
                    <Table.Td ff="monospace">{inZone(ms, z)}</Table.Td>
                    <Table.Td w={40}>
                      <ActionIcon
                        variant="subtle"
                        color="gray"
                        size="sm"
                        onClick={() => setZones((cur) => cur.filter((x) => x !== z))}
                        aria-label={`Remove ${z}`}
                      >
                        <IconX size={14} />
                      </ActionIcon>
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
