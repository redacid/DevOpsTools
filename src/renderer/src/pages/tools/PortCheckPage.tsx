import { useSaved } from '../../saved'
import { t } from '../../i18n'
import { useState } from 'react'
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Group,
  NumberInput,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Tooltip
} from '@mantine/core'
import { IconPlugConnected } from '@tabler/icons-react'
import { ipcError } from '../../ipcError'

const SERVICES: Record<number, string> = {
  21: 'FTP',
  22: 'SSH',
  25: 'SMTP',
  53: 'DNS',
  80: 'HTTP',
  110: 'POP3',
  143: 'IMAP',
  443: 'HTTPS',
  465: 'SMTPS',
  587: 'Submission',
  993: 'IMAPS',
  1433: 'MSSQL',
  2375: 'Docker',
  2376: 'Docker TLS',
  2379: 'etcd',
  3000: 'Grafana',
  3306: 'MySQL',
  3389: 'RDP',
  5432: 'PostgreSQL',
  5672: 'AMQP',
  6379: 'Redis',
  6443: 'Kubernetes API',
  8080: 'HTTP alt',
  8443: 'HTTPS alt',
  9000: 'MinIO',
  9090: 'Prometheus',
  9092: 'Kafka',
  9200: 'Elasticsearch',
  10250: 'Kubelet',
  11211: 'Memcached',
  27017: 'MongoDB'
}

const PRESETS: [string, string][] = [
  ['Web', '80, 443, 8080, 8443'],
  ['Databases', '3306, 5432, 6379, 27017, 9200, 11211'],
  ['Kubernetes', '6443, 2379, 10250, 443'],
  ['Mail', '25, 465, 587, 143, 993'],
  ['Common', '22, 53, 80, 443, 3306, 5432, 6379, 8080']
]

type Result =
  | { port: number; state: 'pending' }
  | { port: number; state: 'open'; ms: number }
  | { port: number; state: 'closed' | 'timeout' | 'error'; reason: string }

/** "22, 80-82 443" → [22, 80, 81, 82, 443] */
function parsePorts(s: string): number[] {
  const out: number[] = []
  for (const part of s.split(/[\s,;]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/)
    if (!m) throw new Error(`"${part}" is not a port or range`)
    const a = Number(m[1])
    const b = Number(m[2] ?? m[1])
    if (a < 1 || b > 65535 || a > b) throw new Error(`"${part}" is out of range 1–65535`)
    if (b - a > 1024) throw new Error(`"${part}" is too large a range (max 1024 ports)`)
    for (let p = a; p <= b; p++) if (!out.includes(p)) out.push(p)
  }
  if (out.length > 1024) throw new Error('At most 1024 ports at a time')
  return out
}

const COLOR = { open: 'green', closed: 'red', timeout: 'gray', error: 'orange', pending: 'blue' }
const LABEL = {
  open: 'open',
  closed: 'closed',
  timeout: 'no answer',
  error: 'error',
  pending: '…'
}

function classify(err: string): 'closed' | 'timeout' | 'error' {
  if (/ECONNREFUSED/.test(err)) return 'closed'
  if (/timed out|ETIMEDOUT|EHOSTUNREACH/.test(err)) return 'timeout'
  return 'error'
}

export default function PortCheckPage(): React.JSX.Element {
  const [host, setHost] = useSaved('PortCheck.host', 'github.com')
  const [ports, setPorts] = useSaved('PortCheck.ports', '22, 80, 443, 3306, 5432, 6379, 8080')
  const [timeout, setTimeoutMs] = useSaved<number | string>('PortCheck.timeout', 3000)
  const [results, setResults] = useState<Result[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const run = async (): Promise<void> => {
    let list: number[]
    try {
      list = parsePorts(ports)
      if (!host.trim()) throw new Error('Enter a host')
    } catch (err) {
      setError((err as Error).message)
      return
    }
    setError(undefined)
    setBusy(true)
    setResults(list.map((port) => ({ port, state: 'pending' })))
    const set = (r: Result): void =>
      setResults((cur) => cur.map((x) => (x.port === r.port ? r : x)))
    // A few connections at a time: friendlier to the target and to firewalls.
    const queue = [...list]
    const worker = async (): Promise<void> => {
      for (let port = queue.shift(); port !== undefined; port = queue.shift()) {
        try {
          const ms = await window.api.net.checkPort(host, port, Number(timeout) || 3000)
          set({ port, state: 'open', ms })
        } catch (err) {
          const reason = ipcError(err)
          set({ port, state: classify(reason), reason })
        }
      }
    }
    await Promise.all(Array.from({ length: 8 }, worker))
    setBusy(false)
  }

  const open = results.filter((r) => r.state === 'open')
  const maxMs = Math.max(1, ...open.map((r) => (r.state === 'open' ? r.ms : 0)))

  return (
    <Stack maw={1000}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          run()
        }}
      >
        <Stack gap="xs">
          <Group align="end">
            <TextInput
              label={t('Host')}
              w={260}
              value={host}
              onChange={(e) => setHost(e.currentTarget.value)}
            />
            <TextInput
              label={t('Ports')}
              description={t('Comma or space separated, ranges like 8000-8010')}
              style={{ flex: 1 }}
              miw={260}
              value={ports}
              onChange={(e) => setPorts(e.currentTarget.value)}
            />
            <NumberInput
              label={t('Timeout, ms')}
              w={120}
              min={200}
              max={30000}
              step={500}
              value={timeout}
              onChange={setTimeoutMs}
            />
            <Button type="submit" loading={busy} leftSection={<IconPlugConnected size={16} />}>
              {t('Check')}
            </Button>
          </Group>
          <Group gap={6}>
            <Text size="xs" c="dimmed">
              {t('Presets:')}
            </Text>
            {PRESETS.map(([label, value]) => (
              <Badge
                key={label}
                variant="light"
                style={{ cursor: 'pointer' }}
                onClick={() => setPorts(value)}
              >
                {label}
              </Badge>
            ))}
          </Group>
        </Stack>
      </form>

      {error && (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      )}

      {results.length > 0 && (
        <>
          <Text size="sm" c="dimmed">
            {open.length} of {results.length} open
            {busy && ` · checking ${results.filter((r) => r.state === 'pending').length} more…`}
          </Text>
          <SimpleGrid cols={{ base: 2, sm: 3, md: 4 }} spacing="xs">
            {results.map((r) => (
              <Tooltip
                key={r.port}
                label={
                  'reason' in r ? r.reason : r.state === 'open' ? 'TCP connection accepted' : ''
                }
                disabled={r.state === 'pending'}
              >
                <Card
                  withBorder
                  p="xs"
                  style={{ borderLeft: `4px solid var(--mantine-color-${COLOR[r.state]}-filled)` }}
                >
                  <Group justify="space-between" wrap="nowrap">
                    <Box>
                      <Text fw={700} ff="monospace">
                        {r.port}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {SERVICES[r.port] ?? '—'}
                      </Text>
                    </Box>
                    <Stack gap={2} align="end">
                      <Badge color={COLOR[r.state]} variant="light">
                        {LABEL[r.state]}
                      </Badge>
                      {r.state === 'open' && (
                        <Text size="xs" c="dimmed">
                          {Math.round(r.ms)} ms
                        </Text>
                      )}
                    </Stack>
                  </Group>
                  {r.state === 'open' && (
                    <Box
                      mt={6}
                      h={3}
                      style={{
                        width: `${Math.max(4, (r.ms / maxMs) * 100)}%`,
                        borderRadius: 2,
                        background: 'var(--mantine-color-green-filled)'
                      }}
                    />
                  )}
                </Card>
              </Tooltip>
            ))}
          </SimpleGrid>
          <Text size="xs" c="dimmed">
            open: connection accepted · closed: refused · no answer: dropped by a firewall or the
            host is unreachable
          </Text>
        </>
      )}
    </Stack>
  )
}
