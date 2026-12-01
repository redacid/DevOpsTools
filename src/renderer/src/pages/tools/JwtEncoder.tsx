import { useEffect, useMemo, useState } from 'react'
import {
  ActionIcon,
  Alert,
  Autocomplete,
  Badge,
  Button,
  Card,
  Checkbox,
  Code,
  CopyButton,
  Group,
  Menu,
  NumberInput,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Table,
  TagsInput,
  Text,
  Textarea,
  TextInput,
  Title,
  Tooltip
} from '@mantine/core'
import { IconArrowRight, IconKey, IconPlus, IconRefresh, IconTrash } from '@tabler/icons-react'
import { t } from '../../i18n'
import { randomSecret } from './generators'
import {
  ALGORITHMS,
  CLAIM_INFO,
  generateKeyPair,
  hmacKeyBytes,
  isHmac,
  signJwt,
  type ClaimType
} from './jwt'
import { fromPickerValue, toPickerValue } from './timestamp'
import DateTimeField from '../../components/DateTimeField'
import { hour12 } from '../../time'

const MONO = { input: { fontFamily: 'var(--mantine-font-family-monospace)', fontSize: 13 } }
const PART_COLORS = ['red', 'violet', 'cyan']
const CUSTOM_TYPES: { value: ClaimType | 'number'; label: string }[] = [
  { value: 'string', label: 'text' },
  { value: 'number', label: 'number' },
  { value: 'bool', label: 'true / false' },
  { value: 'list', label: 'list' },
  { value: 'json', label: 'JSON' }
]

const nowS = (): number => Math.floor(Date.now() / 1000)
const SHIFTS: [string, number][] = [
  ['now', 0],
  ['+15 min', 900],
  ['+1 h', 3600],
  ['+1 day', 86400],
  ['+30 days', 30 * 86400]
]

type RowType = ClaimType | 'number'
interface Row {
  id: number
  key: string
  type: RowType
  value: unknown
  /** Text being edited for JSON values, kept even while it doesn't parse */
  text?: string
}

let nextId = 1
const typeOf = (key: string, value?: unknown): RowType => {
  const known = CLAIM_INFO[key]?.type
  if (known) return known
  if (typeof value === 'number') return 'number'
  if (typeof value === 'boolean') return 'bool'
  if (Array.isArray(value) && value.every((v) => typeof v === 'string')) return 'list'
  if (value !== null && typeof value === 'object') return 'json'
  return 'string'
}

const defaultValue = (type: RowType): unknown =>
  type === 'time'
    ? nowS()
    : type === 'bool'
      ? true
      : type === 'list'
        ? []
        : type === 'number'
          ? 0
          : type === 'json'
            ? {}
            : ''

const rowsFrom = (obj: Record<string, unknown>): Row[] =>
  Object.entries(obj).map(([key, value]) => {
    const type = typeOf(key, value)
    return {
      id: nextId++,
      key,
      type,
      value,
      text: type === 'json' ? JSON.stringify(value, null, 2) : undefined
    }
  })

/** Payload object from the table; empty optional values are left out. */
function payloadOf(rows: Row[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const r of rows) {
    if (!r.key.trim()) continue
    if (r.type === 'audience') {
      const list = r.value as string[]
      if (!list.length) continue
      out[r.key] = list.length === 1 ? list[0] : list
    } else out[r.key] = r.value
  }
  return out
}

function TimeValue(props: {
  value: number
  utc: boolean
  onChange: (v: number) => void
}): React.JSX.Element {
  const { value, utc, onChange } = props
  return (
    <Stack gap={4}>
      <Group gap={6} wrap="nowrap">
        <DateTimeField
          size="xs"
          w={hour12 ? 210 : 180}
          value={toPickerValue(value * 1000, utc)}
          onChange={(v) => {
            const ms = fromPickerValue(v, utc)
            if (ms !== undefined) onChange(Math.floor(ms / 1000))
          }}
        />
        <Text size="xs" ff="monospace" c="dimmed">
          {value}
        </Text>
      </Group>
      <Group gap={4}>
        {SHIFTS.map(([label, sec]) => (
          <Badge
            key={label}
            size="xs"
            variant="light"
            tt="none"
            style={{ cursor: 'pointer' }}
            onClick={() => onChange(nowS() + sec)}
          >
            {label}
          </Badge>
        ))}
      </Group>
    </Stack>
  )
}

/** Editor for one claim value, by type. */
function ValueEditor(props: {
  row: Row
  utc: boolean
  onChange: (patch: Partial<Row>) => void
}): React.JSX.Element {
  const { row, utc, onChange } = props
  switch (row.type) {
    case 'time':
      return (
        <TimeValue
          value={Number(row.value) || 0}
          utc={utc}
          onChange={(v) => onChange({ value: v })}
        />
      )
    case 'bool':
      return (
        <Switch
          checked={!!row.value}
          onChange={(e) => onChange({ value: e.currentTarget.checked })}
        />
      )
    case 'number':
      return (
        <NumberInput
          size="xs"
          value={Number(row.value)}
          onChange={(v) => onChange({ value: Number(v) || 0 })}
        />
      )
    case 'list':
    case 'audience':
      return (
        <TagsInput
          size="xs"
          placeholder={t('Type and press Enter')}
          value={(row.value as string[]) ?? []}
          onChange={(v) => onChange({ value: v })}
        />
      )
    case 'json': {
      let error = ''
      try {
        JSON.parse(row.text ?? '')
      } catch (err) {
        error = (err as Error).message
      }
      return (
        <Textarea
          size="xs"
          autosize
          minRows={1}
          maxRows={8}
          styles={MONO}
          value={row.text ?? ''}
          error={error || undefined}
          onChange={(e) => {
            const text = e.currentTarget.value
            try {
              onChange({ text, value: JSON.parse(text) })
            } catch {
              onChange({ text })
            }
          }}
        />
      )
    }
    default:
      return (
        <TextInput
          size="xs"
          value={String(row.value ?? '')}
          onChange={(e) => onChange({ value: e.currentTarget.value })}
        />
      )
  }
}

function ClaimsTable(props: {
  rows: Row[]
  setRows: (f: (r: Row[]) => Row[]) => void
}): React.JSX.Element {
  const { rows, setRows } = props
  const [utc, setUtc] = useState('local')
  const used = new Set(rows.map((r) => r.key))
  const set = (id: number, patch: Partial<Row>): void =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  const add = (key: string): void => {
    const type = typeOf(key)
    setRows((rs) => [
      ...rs,
      {
        id: nextId++,
        key,
        type,
        value: defaultValue(type),
        text: type === 'json' ? '{}' : undefined
      }
    ])
  }

  return (
    <Card withBorder p={0}>
      <Group justify="space-between" p="sm" pb={0}>
        <Title order={6}>{t('Claims')}</Title>
        <Group gap="xs">
          <Text size="xs" c="dimmed">
            {t('Dates in')}
          </Text>
          <SegmentedControl
            size="xs"
            value={utc}
            onChange={setUtc}
            data={[
              { value: 'local', label: t('Local time') },
              { value: 'utc', label: 'UTC' }
            ]}
          />
          <Menu position="bottom-end" withinPortal>
            <Menu.Target>
              <Button size="xs" variant="light" leftSection={<IconPlus size={14} />}>
                {t('Add claim')}
              </Button>
            </Menu.Target>
            <Menu.Dropdown style={{ overflowY: 'auto', maxHeight: 420 }}>
              {Object.entries(CLAIM_INFO)
                .filter(([k]) => !used.has(k))
                .map(([k, info]) => (
                  <Menu.Item key={k} onClick={() => add(k)}>
                    <Group gap={6} wrap="nowrap">
                      <Code>{k}</Code>
                      <Text size="sm">{t(info.label)}</Text>
                      <Text size="xs" c="dimmed">
                        {info.spec}
                      </Text>
                    </Group>
                  </Menu.Item>
                ))}
              <Menu.Divider />
              <Menu.Item onClick={() => add('')}>{t('Custom claim…')}</Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </Group>
      </Group>
      <Table verticalSpacing={6} fz="sm" mt="xs">
        <Table.Thead>
          <Table.Tr>
            <Table.Th w={170}>{t('Claim')}</Table.Th>
            <Table.Th>{t('Value')}</Table.Th>
            <Table.Th w="34%">{t('Meaning')}</Table.Th>
            <Table.Th w={36} />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((r) => {
            const info = CLAIM_INFO[r.key]
            return (
              <Table.Tr key={r.id}>
                <Table.Td style={{ verticalAlign: 'top' }}>
                  <Autocomplete
                    size="xs"
                    styles={MONO}
                    placeholder="claim"
                    data={Object.keys(CLAIM_INFO).filter((k) => k === r.key || !used.has(k))}
                    value={r.key}
                    onChange={(key) => {
                      const known = CLAIM_INFO[key]?.type
                      // Switching to a known claim brings its editor; keep the value if it fits.
                      set(
                        r.id,
                        known && known !== r.type
                          ? {
                              key,
                              type: known,
                              value: defaultValue(known),
                              text: known === 'json' ? '{}' : undefined
                            }
                          : { key }
                      )
                    }}
                  />
                  {!info && (
                    <Select
                      mt={4}
                      size="xs"
                      data={CUSTOM_TYPES}
                      value={r.type}
                      onChange={(v) => {
                        const type = (v ?? 'string') as RowType
                        set(r.id, {
                          type,
                          value: defaultValue(type),
                          text: type === 'json' ? '{}' : undefined
                        })
                      }}
                      allowDeselect={false}
                    />
                  )}
                </Table.Td>
                <Table.Td style={{ verticalAlign: 'top' }}>
                  <ValueEditor row={r} utc={utc === 'utc'} onChange={(patch) => set(r.id, patch)} />
                </Table.Td>
                <Table.Td style={{ verticalAlign: 'top' }}>
                  {info ? (
                    <>
                      <Text size="xs" fw={600}>
                        {t(info.label)}{' '}
                        <Text span size="xs" c="dimmed" fw={400}>
                          · {info.spec}
                        </Text>
                      </Text>
                      <Text size="xs" c="dimmed">
                        {t(info.help)}
                      </Text>
                    </>
                  ) : (
                    <Text size="xs" c="dimmed">
                      {r.key ? t('Custom claim') : ''}
                    </Text>
                  )}
                </Table.Td>
                <Table.Td style={{ verticalAlign: 'top' }}>
                  <ActionIcon
                    variant="subtle"
                    color="red"
                    onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}
                    aria-label="Remove"
                  >
                    <IconTrash size={14} />
                  </ActionIcon>
                </Table.Td>
              </Table.Tr>
            )
          })}
        </Table.Tbody>
      </Table>
    </Card>
  )
}

/** Builds and signs a JWT locally with WebCrypto: header fields, a claims table, and a key. */
export default function JwtEncoder({
  onOpen
}: {
  onOpen: (token: string) => void
}): React.JSX.Element {
  const [alg, setAlg] = useState<string>('HS256')
  const [typ, setTyp] = useState('JWT')
  const [kid, setKid] = useState('')
  const [rows, setRows] = useState<Row[]>(() =>
    rowsFrom({
      iss: 'https://auth.example.com',
      sub: '1234567890',
      aud: ['my-api'],
      name: 'Jane Doe',
      iat: nowS(),
      exp: nowS() + 3600
    })
  )
  const [jsonMode, setJsonMode] = useState(false)
  const [jsonText, setJsonText] = useState('')
  const [jsonError, setJsonError] = useState('')
  const [key, setKey] = useState('')
  const [secretBase64, setSecretBase64] = useState(false)
  const [publicPem, setPublicPem] = useState('')
  const [token, setToken] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const header = useMemo(
    () => ({ alg, ...(typ ? { typ } : {}), ...(kid ? { kid } : {}) }),
    [alg, typ, kid]
  )
  const payload = useMemo(() => payloadOf(rows), [rows])

  // Re-sign whenever anything changes; a stale result is dropped.
  useEffect(() => {
    let stale = false
    signJwt(header, payload, { key, secretBase64 }).then(
      (tok) => !stale && (setToken(tok), setError('')),
      (err) => !stale && (setToken(''), setError((err as Error).message))
    )
    return () => {
      stale = true
    }
  }, [header, payload, key, secretBase64])

  const changeAlg = (next: string): void => {
    // A key for one family is useless for another.
    if (isHmac(next) !== isHmac(alg) || (!isHmac(next) && next.slice(0, 2) !== alg.slice(0, 2))) {
      setKey('')
      setPublicPem('')
    }
    setAlg(next)
  }

  const toggleJson = (on: boolean): void => {
    if (on) {
      setJsonText(JSON.stringify(payload, null, 2))
      setJsonError('')
      setJsonMode(true)
      return
    }
    try {
      const v = JSON.parse(jsonText)
      if (!v || typeof v !== 'object' || Array.isArray(v))
        throw new Error('Payload must be a JSON object')
      setRows(rowsFrom(v))
      setJsonMode(false)
    } catch (err) {
      setJsonError((err as Error).message)
    }
  }

  const generate = async (): Promise<void> => {
    if (isHmac(alg)) {
      // As many random bytes as the hash is long (RFC 7518), base64url.
      setKey(randomSecret(Number(alg.slice(2)) / 8, 'base64url'))
      setSecretBase64(true)
      return
    }
    setBusy(true)
    try {
      const pair = await generateKeyPair(alg)
      setKey(pair.privatePem)
      setPublicPem(pair.publicPem)
    } finally {
      setBusy(false)
    }
  }

  const minBytes = Number(alg.slice(2)) / 8
  const weakSecret = isHmac(alg) && key && hmacKeyBytes({ key, secretBase64 }) < minBytes

  return (
    <Stack>
      <Card withBorder p="sm">
        <Title order={6} mb="xs">
          {t('Header')}
        </Title>
        <Group align="end">
          <Select
            label={t('Algorithm')}
            description="alg"
            w={140}
            data={[...ALGORITHMS]}
            value={alg}
            onChange={(v) => v && changeAlg(v)}
            allowDeselect={false}
          />
          <TextInput
            label={t('Type')}
            description="typ"
            w={120}
            value={typ}
            onChange={(e) => setTyp(e.currentTarget.value)}
          />
          <TextInput
            label={t('Key ID')}
            description={t('kid, optional: which key verifies it')}
            w={260}
            value={kid}
            onChange={(e) => setKid(e.currentTarget.value)}
          />
        </Group>
      </Card>

      <Group justify="space-between">
        <Text size="xs" c="dimmed">
          {t('Signed locally; nothing leaves this computer.')}
        </Text>
        <Switch
          label={t('Edit payload as JSON')}
          checked={jsonMode}
          onChange={(e) => toggleJson(e.currentTarget.checked)}
        />
      </Group>

      {jsonMode ? (
        <Stack gap={4}>
          <Textarea
            autosize
            minRows={8}
            maxRows={24}
            styles={MONO}
            value={jsonText}
            onChange={(e) => setJsonText(e.currentTarget.value)}
          />
          {jsonError && (
            <Alert color="red" p="xs">
              {jsonError}
            </Alert>
          )}
        </Stack>
      ) : (
        <ClaimsTable rows={rows} setRows={setRows} />
      )}

      <SimpleGrid cols={{ base: 1, md: 2 }}>
        <Card withBorder p="sm">
          <Text size="sm" fw={500} mb={4}>
            {t('Header')} · JSON
          </Text>
          <Code block>{JSON.stringify(header, null, 2)}</Code>
        </Card>
        <Card withBorder p="sm">
          <Text size="sm" fw={500} mb={4}>
            {t('Payload')} · JSON
          </Text>
          <Code block style={{ userSelect: 'text' }}>
            {jsonMode ? jsonText : JSON.stringify(payload, null, 2)}
          </Code>
        </Card>
      </SimpleGrid>

      <Card withBorder p="sm">
        <Group justify="space-between" mb="xs">
          <Title order={6}>
            {isHmac(alg) ? t('Shared secret') : t('Private key (PKCS#8 PEM or JWK)')}
          </Title>
          <Button
            size="xs"
            variant="light"
            loading={busy}
            leftSection={isHmac(alg) ? <IconRefresh size={14} /> : <IconKey size={14} />}
            onClick={generate}
          >
            {isHmac(alg) ? t('Generate secret') : t('Generate key pair')}
          </Button>
        </Group>
        <Stack gap="xs">
          <Textarea
            autosize
            minRows={isHmac(alg) ? 1 : 4}
            maxRows={14}
            styles={MONO}
            placeholder={isHmac(alg) ? 'secret' : '-----BEGIN PRIVATE KEY-----'}
            value={key}
            onChange={(e) => {
              setKey(e.currentTarget.value)
              setPublicPem('')
            }}
          />
          {isHmac(alg) && (
            <Checkbox
              label={t('Secret is base64 encoded')}
              checked={secretBase64}
              onChange={(e) => setSecretBase64(e.currentTarget.checked)}
            />
          )}
          {weakSecret && (
            <Text size="xs" c="orange">
              {t('Secret is shorter than the hash')} ({hmacKeyBytes({ key, secretBase64 })} &lt;{' '}
              {minBytes} {t('bytes')}); RFC 7518
            </Text>
          )}
          {publicPem && (
            <Stack gap={4}>
              <Group justify="space-between">
                <Text size="sm" fw={500}>
                  {t('Public key (for verifying)')}
                </Text>
                <CopyButton value={publicPem}>
                  {({ copied, copy }) => (
                    <Button size="compact-xs" variant="subtle" onClick={copy}>
                      {copied ? 'Copied' : 'Copy'}
                    </Button>
                  )}
                </CopyButton>
              </Group>
              <Code block>{publicPem}</Code>
            </Stack>
          )}
        </Stack>
      </Card>

      {error && key ? (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      ) : null}

      {token && (
        <Card withBorder p="sm">
          <Group justify="space-between" mb="xs">
            <Title order={6}>{t('Token')}</Title>
            <Group gap="xs">
              <CopyButton value={token}>
                {({ copied, copy }) => (
                  <Button size="xs" variant="light" onClick={copy}>
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                )}
              </CopyButton>
              <Tooltip label={t('Decode it and check the signature')}>
                <Button
                  size="xs"
                  variant="default"
                  rightSection={<IconArrowRight size={14} />}
                  onClick={() => onOpen(token)}
                >
                  {t('Open in decoder')}
                </Button>
              </Tooltip>
            </Group>
          </Group>
          <Text ff="monospace" fz="xs" style={{ wordBreak: 'break-all', userSelect: 'text' }}>
            {token.split('.').map((part, i) => (
              <span key={i}>
                {i > 0 && (
                  <Text span inherit c="dimmed">
                    .
                  </Text>
                )}
                <Text span inherit c={`${PART_COLORS[i]}.5`}>
                  {part}
                </Text>
              </span>
            ))}
          </Text>
        </Card>
      )}
    </Stack>
  )
}
