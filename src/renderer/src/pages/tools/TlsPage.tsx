import { useSaved } from '../../saved'
import { t } from '../../i18n'
import { useState } from 'react'
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Code,
  Collapse,
  CopyButton,
  Group,
  NumberInput,
  SegmentedControl,
  Stack,
  Table,
  Text,
  Textarea,
  TextInput,
  ThemeIcon,
  Title,
  UnstyledButton
} from '@mantine/core'
import {
  IconArrowDown,
  IconCertificate,
  IconChevronDown,
  IconChevronRight,
  IconLock,
  IconSearch
} from '@tabler/icons-react'
import type { CertInfo, TlsResult } from '../../../../shared/types'
import TimeRange from '../../components/TimeRange'
import { ipcError } from '../../ipcError'
import { span } from '../../time'

const DAY = 86_400_000

/** Accepts host, host:port or a URL. */
function parseTarget(input: string, fallbackPort: number): { host: string; port: number } {
  const s = input.trim()
  try {
    if (/^[a-z]+:\/\//i.test(s)) {
      const u = new URL(s)
      return { host: u.hostname.replace(/^\[|\]$/g, ''), port: Number(u.port) || 443 }
    }
  } catch {
    // fall through to host[:port]
  }
  const m = s.match(/^\[?([^\]]+?)\]?(?::(\d+))?$/)
  // A bare IPv6 address has several colons and no port.
  if (s.split(':').length > 2 && !s.startsWith('[')) return { host: s, port: fallbackPort }
  return { host: m?.[1] ?? s, port: m?.[2] ? Number(m[2]) : fallbackPort }
}

function expiryColor(validTo: number, now: number): string {
  const left = validTo - now
  return left < 0 ? 'red' : left < 14 * DAY ? 'red' : left < 30 * DAY ? 'yellow' : 'green'
}

function ExpiryBadge({ c, now }: { c: CertInfo; now: number }): React.JSX.Element {
  const left = c.validTo - now
  const color = expiryColor(c.validTo, now)
  if (now < c.validFrom)
    return (
      <Badge color="orange" variant="light">
        {t('Not valid yet')}
      </Badge>
    )
  return (
    <Badge color={color} variant="light">
      {left < 0 ? `Expired ${span(left)} ago` : `${Math.floor(left / DAY)} days left`}
    </Badge>
  )
}

function Dn({ entries }: { entries: [string, string][] }): React.JSX.Element {
  return (
    <Text size="xs" ff="monospace" style={{ userSelect: 'text' }}>
      {entries.map(([k, v]) => `${k}=${v}`).join(', ')}
    </Text>
  )
}

/** One certificate in the chain: summary line, expandable details. */
function CertCard(props: {
  c: CertInfo
  role: string
  now: number
  defaultOpen: boolean
}): React.JSX.Element {
  const { c, role, now } = props
  const [open, setOpen] = useState(props.defaultOpen)
  const rows: [string, React.ReactNode][] = [
    ['Subject', <Dn key="s" entries={c.subject} />],
    ['Issuer', <Dn key="i" entries={c.issuer} />],
    ['Key', c.key],
    ['Serial', <Code key="n">{c.serial}</Code>],
    [
      'SHA-256',
      <Code key="f" style={{ wordBreak: 'break-all' }}>
        {c.fingerprint256}
      </Code>
    ]
  ]
  return (
    <Card withBorder p="sm">
      <UnstyledButton onClick={() => setOpen((o) => !o)} w="100%">
        <Group wrap="nowrap" gap="sm">
          <ThemeIcon variant="light" color={c.isCA ? 'violet' : 'blue'} size={34} radius="md">
            <IconCertificate size={20} />
          </ThemeIcon>
          <Box style={{ flex: 1, minWidth: 0 }}>
            <Group gap={6}>
              <Text fw={600} truncate>
                {c.subjectCN || '(no CN)'}
              </Text>
              <Badge size="xs" variant="default">
                {role}
              </Badge>
              {c.selfSigned && (
                <Badge size="xs" color="gray" variant="light">
                  {t('self-signed')}
                </Badge>
              )}
            </Group>
            <Text size="xs" c="dimmed" truncate>
              issued by {c.issuerCN || '?'} · {c.key}
            </Text>
          </Box>
          <ExpiryBadge c={c} now={now} />
          {open ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}
        </Group>
      </UnstyledButton>
      <Collapse in={open}>
        <Stack gap="xs" mt="sm">
          <TimeRange
            start={c.validFrom}
            end={c.validTo}
            now={now}
            color={expiryColor(c.validTo, now)}
            startLabel="from"
            endLabel="until"
          />
          {c.san.length > 0 && (
            <Group gap={4}>
              {c.san.map((n) => (
                <Badge key={n} variant="default" tt="none" ff="monospace">
                  {n}
                </Badge>
              ))}
            </Group>
          )}
          <Table verticalSpacing={2} fz="sm">
            <Table.Tbody>
              {rows.map(([k, v]) => (
                <Table.Tr key={k}>
                  <Table.Td c="dimmed" w={90}>
                    {k}
                  </Table.Td>
                  <Table.Td>{v}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
          <Group>
            <CopyButton value={c.pem}>
              {({ copied, copy }) => (
                <Button size="compact-xs" variant="subtle" onClick={copy}>
                  {copied ? 'Copied' : 'Copy PEM'}
                </Button>
              )}
            </CopyButton>
          </Group>
        </Stack>
      </Collapse>
    </Card>
  )
}

function Chain({ chain, now }: { chain: CertInfo[]; now: number }): React.JSX.Element {
  return (
    <Stack gap={4}>
      {chain.map((c, i) => (
        <Stack key={c.fingerprint256 + i} gap={4}>
          {i > 0 && (
            <Group justify="center" c="dimmed">
              <IconArrowDown size={16} />
              <Text size="xs">{t('signed by')}</Text>
            </Group>
          )}
          <CertCard
            c={c}
            now={now}
            defaultOpen={i === 0}
            role={i === 0 ? 'leaf' : c.selfSigned ? 'root' : 'intermediate'}
          />
        </Stack>
      ))}
    </Stack>
  )
}

export default function TlsPage(): React.JSX.Element {
  const [mode, setMode] = useSaved<'server' | 'pem'>('Tls.mode', 'server')
  const [target, setTarget] = useSaved('Tls.target', 'github.com')
  const [port, setPort] = useSaved<number | string>('Tls.port', 443)
  const [sni, setSni] = useSaved('Tls.sni', '')
  const [pem, setPem] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [result, setResult] = useState<TlsResult>()
  const [certs, setCerts] = useState<CertInfo[]>()
  const [now, setNow] = useState(() => Date.now())

  const run = async (): Promise<void> => {
    setBusy(true)
    setError(undefined)
    setNow(Date.now())
    try {
      if (mode === 'server') {
        const { host, port: p } = parseTarget(target, Number(port) || 443)
        setResult(await window.api.tls.inspect(host, p, sni.trim() || undefined))
      } else {
        setCerts(await window.api.tls.parsePem(pem))
      }
    } catch (err) {
      setError(ipcError(err))
      if (mode === 'server') setResult(undefined)
      else setCerts(undefined)
    } finally {
      setBusy(false)
    }
  }

  const leaf = result?.chain[0]

  return (
    <Stack maw={900}>
      <SegmentedControl
        w={300}
        value={mode}
        onChange={(v) => {
          setMode(v as 'server' | 'pem')
          setError(undefined)
        }}
        data={[
          { value: 'server', label: t('Check a server') },
          { value: 'pem', label: t('Decode PEM') }
        ]}
      />
      <form
        onSubmit={(e) => {
          e.preventDefault()
          run()
        }}
      >
        {mode === 'server' ? (
          <Group align="end">
            <TextInput
              label={t('Host')}
              description={t('example.com, host:port or https://… URL')}
              w={320}
              value={target}
              onChange={(e) => setTarget(e.currentTarget.value)}
            />
            <NumberInput
              label={t('Port')}
              w={100}
              min={1}
              max={65535}
              allowDecimal={false}
              value={port}
              onChange={setPort}
            />
            <TextInput
              label={t('SNI (optional)')}
              description={t('Server name to ask for')}
              w={220}
              value={sni}
              onChange={(e) => setSni(e.currentTarget.value)}
            />
            <Button type="submit" loading={busy} leftSection={<IconSearch size={16} />}>
              {t('Check')}
            </Button>
          </Group>
        ) : (
          <Stack>
            <Textarea
              label={t('Certificate(s) in PEM')}
              autosize
              minRows={6}
              maxRows={16}
              styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)' } }}
              placeholder="-----BEGIN CERTIFICATE-----"
              value={pem}
              onChange={(e) => setPem(e.currentTarget.value)}
            />
            <Group>
              <Button type="submit" loading={busy} disabled={!pem.trim()}>
                {t('Decode')}
              </Button>
            </Group>
          </Stack>
        )}
      </form>

      {error && (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      )}

      {mode === 'server' && result && leaf && (
        <>
          <Card withBorder p="sm">
            <Group gap="xs" mb="xs">
              <ThemeIcon color={result.authorized ? 'green' : 'red'} variant="light" radius="md">
                <IconLock size={16} />
              </ThemeIcon>
              <Title order={5}>{result.authorized ? 'Trusted' : 'Not trusted'}</Title>
              {!result.authorized && (
                <Text size="sm" c="red">
                  {result.authorizationError}
                </Text>
              )}
            </Group>
            <Group gap="xs">
              <Badge color={leaf.hostMatches ? 'green' : 'red'} variant="light" tt="none">
                {leaf.hostMatches ? 'Name matches' : 'Name does not match'}
              </Badge>
              <ExpiryBadge c={leaf} now={now} />
              <Badge variant="default" tt="none">
                {result.protocol}
              </Badge>
              <Badge variant="default" tt="none">
                {result.cipher}
              </Badge>
              {result.alpn && (
                <Badge variant="default" tt="none">
                  ALPN {result.alpn}
                </Badge>
              )}
              <Badge variant="default" tt="none">
                {result.address}
              </Badge>
            </Group>
          </Card>
          <Chain chain={result.chain} now={now} />
        </>
      )}

      {mode === 'pem' && certs && <Chain chain={certs} now={now} />}
    </Stack>
  )
}
