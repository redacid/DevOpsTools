import { useEffect, useMemo, useState } from 'react'
import { t } from '../../i18n'
import JwtEncoder from './JwtEncoder'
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
  SegmentedControl,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Textarea,
  Title
} from '@mantine/core'
import { IconShieldCheck } from '@tabler/icons-react'
import TimeRange from '../../components/TimeRange'
import { span } from '../../time'
import { CLAIM_INFO, CLAIMS, decodeJwt, isHmac, TIME_CLAIMS, validity, verifyJwt } from './jwt'

// Signed with HS256 and the secret "devopstools".
const SAMPLE =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2F1dGguZXhhbXBsZS5jb20iLCJzdWIiOiIxMjM0NTY3ODkwIiwiYXVkIjoiZGV2b3BzdG9vbHMiLCJuYW1lIjoiSmFuZSBEb2UiLCJyb2xlcyI6WyJhZG1pbiIsIm9wcyJdLCJpYXQiOjE3NjQ0NjA4MDAsIm5iZiI6MTc2NDQ2MDgwMCwiZXhwIjoxODkzNDU2MDAwfQ._U-oE--ShricxOsdjPkl9c5EoKOV1mxQdhieUSsn8q8'

const PART_COLORS = ['red', 'violet', 'cyan']
const MONO = { input: { fontFamily: 'var(--mantine-font-family-monospace)' } }

const fmtTime = (s: number): string =>
  new Date(s * 1000).toISOString().replace('T', ' ').replace('.000Z', ' UTC')

function JsonBlock({ title, value }: { title: string; value: unknown }): React.JSX.Element {
  const text = JSON.stringify(value, null, 2)
  return (
    <Card withBorder p="sm">
      <Group justify="space-between" mb={4}>
        <Title order={6}>{title}</Title>
        <CopyButton value={text}>
          {({ copied, copy }) => (
            <Button size="compact-xs" variant="subtle" onClick={copy}>
              {copied ? 'Copied' : 'Copy'}
            </Button>
          )}
        </CopyButton>
      </Group>
      <Code block style={{ userSelect: 'text' }}>
        {text}
      </Code>
    </Card>
  )
}

function JwtDecoder(props: { token: string; setToken: (t: string) => void }): React.JSX.Element {
  const { token, setToken } = props
  const [key, setKey] = useState('')
  const [secretBase64, setSecretBase64] = useState(false)
  const [verdict, setVerdict] = useState<{ ok: boolean; text: string }>()
  const [now, setNow] = useState(() => Date.now())

  // Keep the validity badge current while the page is open.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const { jwt, error } = useMemo(() => {
    if (!token.trim()) return { jwt: undefined, error: '' }
    try {
      return { jwt: decodeJwt(token), error: '' }
    } catch (err) {
      return { jwt: undefined, error: (err as Error).message }
    }
  }, [token])

  const alg = String(jwt?.header.alg ?? '')
  const v = jwt && validity(jwt.payload, now)
  const p = jwt?.payload ?? {}
  const start = typeof p.nbf === 'number' ? p.nbf : typeof p.iat === 'number' ? p.iat : undefined

  const verify = async (): Promise<void> => {
    if (!jwt) return
    try {
      const ok = await verifyJwt(jwt, { key, secretBase64 })
      setVerdict({ ok, text: ok ? 'Signature verified' : 'Invalid signature' })
    } catch (err) {
      setVerdict({ ok: false, text: (err as Error).message })
    }
  }

  return (
    <Stack maw={1100}>
      <Textarea
        label="JSON Web Token"
        description={t('Decoded locally; nothing leaves this computer.')}
        autosize
        minRows={3}
        maxRows={8}
        styles={MONO}
        value={token}
        onChange={(e) => {
          setToken(e.currentTarget.value)
          setVerdict(undefined)
        }}
        error={error || undefined}
      />

      {jwt && (
        <>
          <Card withBorder p="sm">
            <Text ff="monospace" fz="xs" style={{ wordBreak: 'break-all', userSelect: 'text' }}>
              {jwt.parts.map((part, i) => (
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
            <Group gap="xs" mt="sm">
              <Badge color={alg === 'none' ? 'red' : 'gray'} variant="light">
                alg {alg || '?'}
              </Badge>
              {jwt.header.typ !== undefined && (
                <Badge color="gray" variant="light">
                  typ {String(jwt.header.typ)}
                </Badge>
              )}
              {jwt.header.kid !== undefined && (
                <Badge color="gray" variant="light" tt="none">
                  kid {String(jwt.header.kid)}
                </Badge>
              )}
              {v?.state === 'valid' && (
                <Badge color={v.expiresIn! < 300_000 ? 'yellow' : 'green'} variant="light">
                  Valid · expires in {span(v.expiresIn!)}
                </Badge>
              )}
              {v?.state === 'expired' && (
                <Badge color="red" variant="light">
                  Expired {span(v.ago)} ago
                </Badge>
              )}
              {v?.state === 'not-yet' && (
                <Badge color="orange" variant="light">
                  Not valid for another {span(v.startsIn)}
                </Badge>
              )}
              {v?.state === 'no-exp' && (
                <Badge color="orange" variant="light">
                  {t('Never expires (no exp)')}
                </Badge>
              )}
            </Group>
            {typeof p.exp === 'number' && start !== undefined && (
              <Box mt="sm">
                <TimeRange
                  start={start * 1000}
                  end={p.exp * 1000}
                  now={now}
                  color={v?.state === 'valid' ? 'green' : 'red'}
                  startLabel={typeof p.nbf === 'number' ? 'nbf' : 'iat'}
                  endLabel="exp"
                />
              </Box>
            )}
          </Card>

          <Card withBorder p={0}>
            <Table verticalSpacing={4} fz="sm">
              <Table.Tbody>
                {Object.entries(jwt.payload).map(([k, val]) => (
                  <Table.Tr key={k}>
                    <Table.Td w={140} ff="monospace">
                      {k}
                    </Table.Td>
                    <Table.Td style={{ userSelect: 'text', wordBreak: 'break-all' }}>
                      {TIME_CLAIMS.includes(k) && typeof val === 'number' ? (
                        <>
                          {fmtTime(val)}{' '}
                          <Text span c="dimmed" size="xs">
                            ({val * 1000 > now ? 'in ' : ''}
                            {span(val * 1000 - now)}
                            {val * 1000 > now ? '' : ' ago'})
                          </Text>
                        </>
                      ) : typeof val === 'string' ? (
                        val
                      ) : (
                        <Code>{JSON.stringify(val)}</Code>
                      )}
                    </Table.Td>
                    <Table.Td w="34%">
                      {CLAIM_INFO[k] ? (
                        <>
                          <Text size="xs" fw={600}>
                            {t(CLAIM_INFO[k].label)}{' '}
                            <Text span size="xs" c="dimmed" fw={400}>
                              · {CLAIM_INFO[k].spec}
                            </Text>
                          </Text>
                          <Text size="xs" c="dimmed">
                            {t(CLAIM_INFO[k].help)}
                          </Text>
                        </>
                      ) : (
                        <Text size="xs" c="dimmed">
                          {CLAIMS[k] ? t(CLAIMS[k]) : ''}
                        </Text>
                      )}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Card>

          <SimpleGrid cols={{ base: 1, md: 2 }}>
            <JsonBlock title={t('Header')} value={jwt.header} />
            <JsonBlock title="Payload" value={jwt.payload} />
          </SimpleGrid>

          <Card withBorder p="sm">
            <Title order={6} mb="xs">
              {t('Verify signature')}
            </Title>
            <Stack gap="xs">
              <Textarea
                autosize
                minRows={2}
                maxRows={10}
                styles={MONO}
                placeholder={
                  isHmac(alg)
                    ? 'Shared secret'
                    : 'Public key: PEM (-----BEGIN PUBLIC KEY-----), JWK or JWKS'
                }
                value={key}
                onChange={(e) => {
                  setKey(e.currentTarget.value)
                  setVerdict(undefined)
                }}
              />
              <Group>
                <Button
                  leftSection={<IconShieldCheck size={16} />}
                  variant="light"
                  disabled={!key}
                  onClick={verify}
                >
                  {t('Verify')}
                </Button>
                {isHmac(alg) && (
                  <Checkbox
                    label={t('Secret is base64 encoded')}
                    checked={secretBase64}
                    onChange={(e) => {
                      setSecretBase64(e.currentTarget.checked)
                      setVerdict(undefined)
                    }}
                  />
                )}
              </Group>
              {verdict && (
                <Alert color={verdict.ok ? 'green' : 'red'} p="xs">
                  {verdict.text}
                </Alert>
              )}
            </Stack>
          </Card>
        </>
      )}
    </Stack>
  )
}

export default function JwtPage(): React.JSX.Element {
  const [mode, setMode] = useState<'decode' | 'encode'>('decode')
  const [token, setToken] = useState(SAMPLE)
  return (
    <Stack maw={1100}>
      <SegmentedControl
        w={260}
        value={mode}
        onChange={(v) => setMode(v as 'decode' | 'encode')}
        data={[
          { value: 'decode', label: t('Decode') },
          { value: 'encode', label: t('Encode') }
        ]}
      />
      {mode === 'decode' ? (
        <JwtDecoder token={token} setToken={setToken} />
      ) : (
        <JwtEncoder
          onOpen={(tok) => {
            setToken(tok)
            setMode('decode')
          }}
        />
      )}
    </Stack>
  )
}
