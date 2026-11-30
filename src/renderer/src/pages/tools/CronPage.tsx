import { useSaved } from '../../saved'
import { t } from '../../i18n'
import { useMemo, useState } from 'react'
import {
  Alert,
  Badge,
  Box,
  Card,
  Group,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip
} from '@mantine/core'
import { span } from '../../time'
import { describe, nextRuns, parseCron } from './cron'

const PRESETS: [string, string][] = [
  ['Every 5 min', '*/5 * * * *'],
  ['Hourly', '0 * * * *'],
  ['Nightly 02:30', '30 2 * * *'],
  ['Weekdays 9:00', '0 9 * * 1-5'],
  ['Every 6 h', '0 */6 * * *'],
  ['Weekly', '@weekly'],
  ['Monthly 1st', '0 0 1 * *']
]

const FIELD_LABELS = ['minute', 'hour', 'day of month', 'month', 'day of week']
const FIELD_HINTS = ['0–59', '0–23', '1–31', '1–12 or JAN–DEC', '0–6 or SUN–SAT (7 = Sun)']
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function fmt(d: Date, utc: boolean): string {
  const opts: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: utc ? 'UTC' : undefined
  }
  return new Intl.DateTimeFormat('en-GB', opts).format(d)
}

/** Next 7 days × 24 hours; cell shade shows how many runs fall in that hour. */
function WeekHeatmap(props: { runs: Date[]; from: Date; utc: boolean }): React.JSX.Element {
  const { runs, from, utc } = props
  const dayStart = (d: Date): number =>
    utc
      ? Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
      : new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const first = dayStart(from)
  const counts = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
  for (const r of runs) {
    const day = Math.round((dayStart(r) - first) / 86_400_000)
    if (day >= 0 && day < 7) counts[day][utc ? r.getUTCHours() : r.getHours()]++
  }
  const max = Math.max(1, ...counts.flat())
  return (
    <Box style={{ overflowX: 'auto' }}>
      <Box
        style={{
          display: 'grid',
          gridTemplateColumns: '90px repeat(24, minmax(18px, 1fr))',
          gap: 2,
          minWidth: 560
        }}
      >
        <Box />
        {Array.from({ length: 24 }, (_, h) => (
          <Text key={h} fz={10} c="dimmed" ta="center">
            {h % 3 === 0 ? h : ''}
          </Text>
        ))}
        {counts.map((row, i) => {
          const date = new Date(first + i * 86_400_000)
          const wd = utc ? date.getUTCDay() : date.getDay()
          return [
            <Text key={`l${i}`} fz="xs" c="dimmed">
              {WEEKDAY_SHORT[wd]} {utc ? date.getUTCDate() : date.getDate()}
            </Text>,
            ...row.map((n, h) => (
              <Tooltip
                key={`${i}-${h}`}
                label={`${n} run${n === 1 ? '' : 's'} · ${String(h).padStart(2, '0')}:00`}
                disabled={!n}
              >
                <Box
                  h={18}
                  style={{
                    borderRadius: 3,
                    background: n
                      ? `color-mix(in srgb, var(--mantine-color-grape-filled) ${25 + (75 * n) / max}%, transparent)`
                      : 'var(--mantine-color-default-border)',
                    opacity: n ? 1 : 0.4
                  }}
                />
              </Tooltip>
            ))
          ]
        })}
      </Box>
    </Box>
  )
}

export default function CronPage(): React.JSX.Element {
  const [expr, setExpr] = useSaved('Cron.expr', '30 2 * * 1-5')
  const [zone, setZone] = useSaved<'local' | 'utc'>('Cron.zone', 'local')
  const [now] = useState(() => new Date())
  const utc = zone === 'utc'

  const { schedule, error } = useMemo(() => {
    try {
      return { schedule: parseCron(expr), error: '' }
    } catch (err) {
      return { schedule: undefined, error: (err as Error).message }
    }
  }, [expr])

  const runs = useMemo(
    () => (schedule ? nextRuns(schedule, now, 10, utc) : []),
    [schedule, now, utc]
  )
  // Enough runs to fill a week of "every minute".
  const weekRuns = useMemo(
    () => (schedule ? nextRuns(schedule, now, 7 * 24 * 60, utc) : []),
    [schedule, now, utc]
  )

  return (
    <Stack maw={1000}>
      <Group align="end">
        <TextInput
          label={t('Cron expression')}
          description={t('minute hour day-of-month month day-of-week, or @daily, @hourly…')}
          w={420}
          styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)', fontSize: 16 } }}
          value={expr}
          onChange={(e) => setExpr(e.currentTarget.value)}
          error={!!error}
        />
        <SegmentedControl
          value={zone}
          onChange={(v) => setZone(v as 'local' | 'utc')}
          data={[
            { value: 'local', label: t('Local time') },
            { value: 'utc', label: 'UTC' }
          ]}
        />
      </Group>
      <Group gap={6}>
        {PRESETS.map(([label, value]) => (
          <Badge
            key={label}
            variant={value === expr ? 'filled' : 'light'}
            color="grape"
            style={{ cursor: 'pointer' }}
            onClick={() => setExpr(value)}
          >
            {label}
          </Badge>
        ))}
      </Group>

      {error ? (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      ) : (
        schedule && (
          <>
            <Card withBorder p="md">
              <Title order={4} mb="sm">
                {describe(schedule)}
              </Title>
              <SimpleGrid cols={5} spacing="xs">
                {schedule.fields.map((f, i) => (
                  <Card key={i} withBorder p="xs" ta="center" bg="var(--mantine-color-grape-light)">
                    <Text ff="monospace" fw={700} size="lg">
                      {f}
                    </Text>
                    <Text size="xs">{FIELD_LABELS[i]}</Text>
                    <Text fz={10} c="dimmed">
                      {FIELD_HINTS[i]}
                    </Text>
                  </Card>
                ))}
              </SimpleGrid>
            </Card>

            <Card withBorder p="sm">
              <Title order={6} mb="xs">
                {t('Next 7 days')}
              </Title>
              <WeekHeatmap runs={weekRuns} from={now} utc={utc} />
            </Card>

            <Card withBorder p={0}>
              <Table verticalSpacing={4} fz="sm">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th w={40}>#</Table.Th>
                    <Table.Th>Next runs ({utc ? 'UTC' : 'local time'})</Table.Th>
                    <Table.Th>{t('In')}</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {runs.map((r, i) => (
                    <Table.Tr key={r.getTime()}>
                      <Table.Td c="dimmed">{i + 1}</Table.Td>
                      <Table.Td ff="monospace">{fmt(r, utc)}</Table.Td>
                      <Table.Td c="dimmed">{span(r.getTime() - now.getTime())}</Table.Td>
                    </Table.Tr>
                  ))}
                  {runs.length === 0 && (
                    <Table.Tr>
                      <Table.Td colSpan={3} c="dimmed">
                        {t('Never runs (e.g. February 30)')}
                      </Table.Td>
                    </Table.Tr>
                  )}
                </Table.Tbody>
              </Table>
            </Card>
          </>
        )
      )}
    </Stack>
  )
}
