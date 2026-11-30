import { useState } from 'react'
import { t } from '../../i18n'
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
  Code,
  CopyButton,
  Group,
  NumberInput,
  ScrollArea,
  Select,
  Stack,
  Table,
  Tabs,
  Text,
  Textarea,
  TextInput,
  Tooltip
} from '@mantine/core'
import { IconArrowRight, IconSend } from '@tabler/icons-react'
import type { HttpHop, HttpRequestSpec, HttpResult } from '../../../../shared/types'
import { ipcError } from '../../ipcError'

const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']
const MONO = { input: { fontFamily: 'var(--mantine-font-family-monospace)' } }

const PHASES = [
  { key: 'dns', label: 'DNS', color: 'cyan' },
  { key: 'connect', label: t('Connect'), color: 'teal' },
  { key: 'tls', label: 'TLS', color: 'violet' },
  { key: 'wait', label: t('Waiting (TTFB)'), color: 'orange' },
  { key: 'download', label: t('Download'), color: 'blue' }
] as const

/** Durations of each phase from the cumulative marks; skipped phases are 0. */
function phases(t: HttpHop['timings']): Record<(typeof PHASES)[number]['key'], number> {
  const dns = t.dns
  const connect = t.connect ? t.connect - dns : 0
  const tls = t.tls ? t.tls - (t.connect || dns) : 0
  const ready = t.tls || t.connect || dns
  return { dns, connect, tls, wait: t.ttfb - ready, download: Math.max(0, t.total - t.ttfb) }
}

function statusColor(s: number): string {
  return s >= 500 ? 'red' : s >= 400 ? 'orange' : s >= 300 ? 'yellow' : s >= 200 ? 'green' : 'gray'
}

const ms = (n: number): string => (n >= 1000 ? `${(n / 1000).toFixed(2)} s` : `${n.toFixed(1)} ms`)

function Waterfall({ hop }: { hop: HttpHop }): React.JSX.Element {
  const p = phases(hop.timings)
  const total = hop.timings.total || hop.timings.ttfb || 1
  return (
    <Stack gap={6}>
      <Group gap={0} h={18} wrap="nowrap" style={{ borderRadius: 4, overflow: 'hidden' }}>
        {PHASES.map(({ key, label, color }) =>
          p[key] > 0 ? (
            <Tooltip key={key} label={`${label}: ${ms(p[key])}`}>
              <Box
                h="100%"
                style={{
                  width: `${(p[key] / total) * 100}%`,
                  minWidth: 3,
                  background: `var(--mantine-color-${color}-filled)`
                }}
              />
            </Tooltip>
          ) : null
        )}
      </Group>
      <Group gap="md">
        {PHASES.map(({ key, label, color }) => (
          <Group key={key} gap={4}>
            <Box
              w={10}
              h={10}
              style={{ borderRadius: 2, background: `var(--mantine-color-${color}-filled)` }}
            />
            <Text size="xs" c={p[key] > 0 ? undefined : 'dimmed'}>
              {label} {p[key] > 0 ? ms(p[key]) : '—'}
            </Text>
          </Group>
        ))}
        <Text size="xs" fw={600}>
          Total {ms(total)}
        </Text>
      </Group>
    </Stack>
  )
}

function prettyBody(r: HttpResult): string {
  if (r.bodyBase64) return `(binary, ${r.size} bytes, base64)\n${r.body.slice(0, 4000)}`
  if (/json/.test(r.contentType)) {
    try {
      return JSON.stringify(JSON.parse(r.body), null, 2)
    } catch {
      // not valid JSON after all
    }
  }
  return r.body
}

export default function HttpClientPage(): React.JSX.Element {
  const [spec, setSpec] = useState<HttpRequestSpec>({
    method: 'GET',
    url: 'https://api.github.com/zen',
    headers: '',
    body: '',
    followRedirects: true,
    insecure: false,
    timeoutMs: 15000
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [result, setResult] = useState<HttpResult>()
  const [curl, setCurl] = useState('')
  const set = (p: Partial<HttpRequestSpec>): void => setSpec((s) => ({ ...s, ...p }))

  const send = async (): Promise<void> => {
    setBusy(true)
    setError(undefined)
    try {
      setCurl(await window.api.http.curl(spec))
      setResult(await window.api.http.send(spec))
    } catch (err) {
      setError(ipcError(err))
      setResult(undefined)
    } finally {
      setBusy(false)
    }
  }

  const last = result?.hops.at(-1)

  return (
    <Stack maw={1100}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <Group align="end" wrap="nowrap">
          <Select
            w={120}
            data={METHODS}
            value={spec.method}
            onChange={(v) => v && set({ method: v })}
            allowDeselect={false}
          />
          <TextInput
            style={{ flex: 1 }}
            styles={MONO}
            placeholder="https://example.com/api"
            value={spec.url}
            onChange={(e) => set({ url: e.currentTarget.value })}
          />
          <Button type="submit" loading={busy} leftSection={<IconSend size={16} />}>
            {t('Send')}
          </Button>
        </Group>
      </form>
      <Group>
        <Checkbox
          label={t('Follow redirects')}
          checked={spec.followRedirects}
          onChange={(e) => set({ followRedirects: e.currentTarget.checked })}
        />
        <Checkbox
          label={t('Skip TLS verification')}
          checked={spec.insecure}
          onChange={(e) => set({ insecure: e.currentTarget.checked })}
        />
        <NumberInput
          size="xs"
          w={140}
          leftSection={<Text size="xs">ms</Text>}
          min={500}
          max={120000}
          step={1000}
          value={spec.timeoutMs}
          onChange={(v) => set({ timeoutMs: Number(v) || 15000 })}
        />
      </Group>
      <Tabs defaultValue="headers">
        <Tabs.List>
          <Tabs.Tab value="headers">{t('Request headers')}</Tabs.Tab>
          <Tabs.Tab value="body" disabled={['GET', 'HEAD'].includes(spec.method)}>
            {t('Body')}
          </Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="headers" pt="xs">
          <Textarea
            autosize
            minRows={2}
            maxRows={8}
            styles={MONO}
            placeholder={'Authorization: Bearer …\nContent-Type: application/json'}
            value={spec.headers}
            onChange={(e) => set({ headers: e.currentTarget.value })}
          />
        </Tabs.Panel>
        <Tabs.Panel value="body" pt="xs">
          <Textarea
            autosize
            minRows={4}
            maxRows={14}
            styles={MONO}
            value={spec.body}
            onChange={(e) => set({ body: e.currentTarget.value })}
          />
        </Tabs.Panel>
      </Tabs>

      {error && (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      )}

      {result && last && (
        <>
          {result.hops.length > 1 && (
            <Group gap={6}>
              {result.hops.map((h, i) => (
                <Group key={i} gap={6} wrap="nowrap">
                  {i > 0 && <IconArrowRight size={14} />}
                  <Tooltip label={h.url}>
                    <Badge color={statusColor(h.status)} variant="light" tt="none">
                      {h.status} {new URL(h.url).host}
                      {new URL(h.url).pathname}
                    </Badge>
                  </Tooltip>
                </Group>
              ))}
            </Group>
          )}
          {result.hops.map((h, i) => (
            <Card key={i} withBorder p="sm">
              <Group justify="space-between" mb="xs">
                <Group gap="xs">
                  <Badge size="lg" color={statusColor(h.status)}>
                    {h.status} {h.statusText}
                  </Badge>
                  <Text size="sm" ff="monospace" c="dimmed" style={{ wordBreak: 'break-all' }}>
                    HTTP/{h.httpVersion} · {h.remoteAddress}
                  </Text>
                </Group>
                {h.tls && (
                  <Tooltip
                    label={`Issued to ${h.tls.subject} by ${h.tls.issuer}, valid until ${new Date(h.tls.validTo).toISOString().slice(0, 10)}`}
                  >
                    <Badge color={h.tls.authorized ? 'green' : 'red'} variant="light" tt="none">
                      {h.tls.protocol} {h.tls.authorized ? '· trusted' : `· ${h.tls.error}`}
                    </Badge>
                  </Tooltip>
                )}
              </Group>
              <Waterfall hop={h} />
            </Card>
          ))}

          <Tabs defaultValue="body">
            <Tabs.List>
              <Tabs.Tab value="body">
                Body{' '}
                <Text span size="xs" c="dimmed">
                  {result.size.toLocaleString('en-US')} B{result.truncated ? ', truncated' : ''}
                </Text>
              </Tabs.Tab>
              <Tabs.Tab value="headers">Headers ({last.headers.length})</Tabs.Tab>
              <Tabs.Tab value="curl">curl</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="body" pt="xs">
              <ScrollArea.Autosize mah="50vh">
                <Code block style={{ userSelect: 'text' }}>
                  {prettyBody(result) || '(empty)'}
                </Code>
              </ScrollArea.Autosize>
            </Tabs.Panel>
            <Tabs.Panel value="headers" pt="xs">
              <Table verticalSpacing={2} fz="sm">
                <Table.Tbody>
                  {last.headers.map(([k, v], i) => (
                    <Table.Tr key={i}>
                      <Table.Td ff="monospace" w={260} c="dimmed">
                        {k}
                      </Table.Td>
                      <Table.Td
                        ff="monospace"
                        style={{ wordBreak: 'break-all', userSelect: 'text' }}
                      >
                        {v}
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Tabs.Panel>
            <Tabs.Panel value="curl" pt="xs">
              <Group align="start" wrap="nowrap">
                <Code block style={{ flex: 1, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
                  {curl}
                </Code>
                <CopyButton value={curl}>
                  {({ copied, copy }) => (
                    <Button size="xs" variant="light" onClick={copy}>
                      {copied ? 'Copied' : 'Copy'}
                    </Button>
                  )}
                </CopyButton>
              </Group>
            </Tabs.Panel>
          </Tabs>
        </>
      )}
    </Stack>
  )
}
