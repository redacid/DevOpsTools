import { useSaved } from '../../saved'
import { t } from '../../i18n'
import { useEffect, useRef, useState } from 'react'
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Group,
  NumberInput,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Table,
  Text,
  TextInput,
  Tooltip
} from '@mantine/core'
import { IconPlayerPlay, IconPlayerStop } from '@tabler/icons-react'
import type { PingReply, TraceHop } from '../../../../shared/types'
import { ipcError } from '../../ipcError'

/** RTT per probe as an SVG line; lost probes are red marks on the axis. */
function RttChart({ replies }: { replies: PingReply[] }): React.JSX.Element {
  const W = 800
  const H = 180
  const pad = 28
  const ok = replies.filter((r) => r.rtt !== undefined)
  const max = Math.max(1, ...ok.map((r) => r.rtt!)) * 1.15
  const n = Math.max(2, replies.length)
  const x = (i: number): number => pad + ((W - pad - 8) * i) / (n - 1)
  const y = (v: number): number => H - 18 - ((H - 30) * v) / max
  const path = replies
    .map((r, i) => (r.rtt === undefined ? null : `${x(i)},${y(r.rtt)}`))
    .filter(Boolean)
    .join(' ')
  const ticks = [0, max / 2, max].map((v) => Math.round(v * 10) / 10)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }}>
      {ticks.map((t) => (
        <g key={t}>
          <line
            x1={pad}
            x2={W - 8}
            y1={y(t)}
            y2={y(t)}
            stroke="var(--mantine-color-default-border)"
          />
          <text x={2} y={y(t) + 4} fontSize={10} fill="var(--mantine-color-dimmed)">
            {t}
          </text>
        </g>
      ))}
      <polyline
        points={path}
        fill="none"
        stroke="var(--mantine-color-teal-filled)"
        strokeWidth={2}
      />
      {replies.map((r, i) =>
        r.rtt === undefined ? (
          <line
            key={i}
            x1={x(i)}
            x2={x(i)}
            y1={H - 18}
            y2={H - 4}
            stroke="var(--mantine-color-red-filled)"
            strokeWidth={3}
          />
        ) : (
          <circle key={i} cx={x(i)} cy={y(r.rtt)} r={2.5} fill="var(--mantine-color-teal-filled)">
            <title>{`#${r.seq}: ${r.rtt} ms`}</title>
          </circle>
        )
      )}
      <text x={W - 8} y={H - 2} fontSize={10} textAnchor="end" fill="var(--mantine-color-dimmed)">
        {t('ms per probe')}
      </text>
    </svg>
  )
}

function Stat({
  label,
  value,
  color
}: {
  label: string
  value: string
  color?: string
}): React.JSX.Element {
  return (
    <Card withBorder p="xs" ta="center">
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Text fw={700} size="lg" c={color}>
        {value}
      </Text>
    </Card>
  )
}

function pingStats(replies: PingReply[]): {
  min: number
  avg: number
  max: number
  jitter: number
  loss: number
} {
  const rtts = replies.filter((r) => r.rtt !== undefined).map((r) => r.rtt!)
  const avg = rtts.reduce((a, b) => a + b, 0) / (rtts.length || 1)
  const jitter =
    rtts.length > 1
      ? rtts.slice(1).reduce((a, v, i) => a + Math.abs(v - rtts[i]), 0) / (rtts.length - 1)
      : 0
  return {
    min: rtts.length ? Math.min(...rtts) : 0,
    avg,
    max: rtts.length ? Math.max(...rtts) : 0,
    jitter,
    loss: replies.length ? ((replies.length - rtts.length) / replies.length) * 100 : 0
  }
}

function TraceTable({ hops }: { hops: TraceHop[] }): React.JSX.Element {
  const best = (h: TraceHop): number | undefined => {
    const r = h.rtts.filter((v): v is number => v !== undefined)
    return r.length ? Math.min(...r) : undefined
  }
  const max = Math.max(1, ...hops.map((h) => best(h) ?? 0))
  return (
    <Card withBorder p={0}>
      <Table verticalSpacing={4} fz="sm">
        <Table.Thead>
          <Table.Tr>
            <Table.Th w={50}>{t('Hop')}</Table.Th>
            <Table.Th>{t('Host')}</Table.Th>
            <Table.Th w={220}>{t('Probes, ms')}</Table.Th>
            <Table.Th w={260}>{t('Latency')}</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {hops.map((h) => {
            const b = best(h)
            return (
              <Table.Tr key={h.hop}>
                <Table.Td>{h.hop}</Table.Td>
                <Table.Td ff="monospace">
                  {h.hosts.length ? (
                    h.hosts.join(', ')
                  ) : (
                    <Text span c="dimmed">
                      {t('no reply')}
                    </Text>
                  )}
                </Table.Td>
                <Table.Td ff="monospace" fz="xs">
                  {h.rtts.map((r) => (r === undefined ? '*' : r.toFixed(1))).join('  ')}
                </Table.Td>
                <Table.Td>
                  {b !== undefined && (
                    <Tooltip label={`best ${b.toFixed(1)} ms`}>
                      <Box
                        h={10}
                        style={{
                          width: `${Math.max(2, (b / max) * 100)}%`,
                          borderRadius: 3,
                          background: `var(--mantine-color-${b < 20 ? 'green' : b < 80 ? 'yellow' : 'red'}-filled)`
                        }}
                      />
                    </Tooltip>
                  )}
                </Table.Td>
              </Table.Tr>
            )
          })}
        </Table.Tbody>
      </Table>
    </Card>
  )
}

export default function PingPage(): React.JSX.Element {
  const [mode, setMode] = useSaved<'ping' | 'trace'>('Ping.mode', 'ping')
  const [host, setHost] = useSaved('Ping.host', '1.1.1.1')
  const [count, setCount] = useSaved<number | string>('Ping.count', 20)
  const [interval, setIntervalS] = useSaved<number | string>('Ping.interval', 0.5)
  const [maxHops, setMaxHops] = useSaved<number | string>('Ping.maxHops', 30)
  const [replies, setReplies] = useState<PingReply[]>([])
  const [hops, setHops] = useState<TraceHop[]>([])
  const [runId, setRunId] = useState<number>()
  const [error, setError] = useState<string>()
  const current = useRef<number | undefined>(undefined)

  useEffect(
    () =>
      window.api.diag.onEvent((e) => {
        if (e.id !== current.current) return
        if (e.kind === 'ping') setReplies((r) => [...r, e.reply])
        else if (e.kind === 'trace')
          setHops((h) => [...h.filter((x) => x.hop !== e.hop.hop), e.hop])
        else if (e.kind === 'done') {
          current.current = undefined
          setRunId(undefined)
          if (e.error) setError(e.error)
        }
      }),
    []
  )

  const start = async (): Promise<void> => {
    setError(undefined)
    setReplies([])
    setHops([])
    try {
      const id =
        mode === 'ping'
          ? await window.api.diag.ping(host.trim(), Number(count) || 20, Number(interval) || 1)
          : await window.api.diag.trace(host.trim(), Number(maxHops) || 30)
      current.current = id
      setRunId(id)
    } catch (err) {
      setError(ipcError(err))
    }
  }

  const stop = (): void => {
    if (runId) window.api.diag.stop(runId)
  }

  const s = pingStats(replies)
  const running = runId !== undefined

  return (
    <Stack maw={1000}>
      <SegmentedControl
        w={260}
        value={mode}
        disabled={running}
        onChange={(v) => setMode(v as 'ping' | 'trace')}
        data={[
          { value: 'ping', label: 'Ping' },
          { value: 'trace', label: 'Traceroute' }
        ]}
      />
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!running) start()
        }}
      >
        <Group align="end">
          <TextInput
            label={t('Host')}
            w={260}
            value={host}
            onChange={(e) => setHost(e.currentTarget.value)}
          />
          {mode === 'ping' ? (
            <>
              <NumberInput
                label={t('Count')}
                w={100}
                min={1}
                max={1000}
                value={count}
                onChange={setCount}
              />
              <NumberInput
                label={t('Interval, s')}
                w={110}
                min={0.2}
                max={10}
                step={0.1}
                decimalScale={1}
                value={interval}
                onChange={setIntervalS}
              />
            </>
          ) : (
            <NumberInput
              label={t('Max hops')}
              w={100}
              min={1}
              max={64}
              value={maxHops}
              onChange={setMaxHops}
            />
          )}
          {running ? (
            <Button
              color="red"
              variant="light"
              leftSection={<IconPlayerStop size={16} />}
              onClick={stop}
            >
              {t('Stop')}
            </Button>
          ) : (
            <Button type="submit" leftSection={<IconPlayerPlay size={16} />}>
              {t('Start')}
            </Button>
          )}
          {running && (
            <Badge variant="light" color="blue">
              {t('running…')}
            </Badge>
          )}
        </Group>
      </form>

      {error && (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      )}

      {mode === 'ping' && replies.length > 0 && (
        <>
          <SimpleGrid cols={{ base: 3, sm: 6 }} spacing="xs">
            <Stat label={t('Sent')} value={String(replies.length)} />
            <Stat
              label={t('Loss')}
              value={`${s.loss.toFixed(0)}%`}
              color={s.loss > 0 ? 'red' : 'green'}
            />
            <Stat label={t('Min')} value={`${s.min.toFixed(1)} ms`} />
            <Stat label={t('Avg')} value={`${s.avg.toFixed(1)} ms`} />
            <Stat label={t('Max')} value={`${s.max.toFixed(1)} ms`} />
            <Stat label={t('Jitter')} value={`${s.jitter.toFixed(1)} ms`} />
          </SimpleGrid>
          <Card withBorder p="sm">
            <RttChart replies={replies} />
          </Card>
        </>
      )}

      {mode === 'trace' && hops.length > 0 && (
        <TraceTable hops={[...hops].sort((a, b) => a.hop - b.hop)} />
      )}
    </Stack>
  )
}
