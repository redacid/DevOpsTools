import { useEffect, useState } from 'react'
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Code,
  CopyButton,
  Group,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  Title
} from '@mantine/core'
import { IconArrowRight, IconKey, IconRefresh } from '@tabler/icons-react'
import { t } from '../../i18n'
import { randomSecret } from './generators'
import { ALGORITHMS, generateKeyPair, hmacKeyBytes, isHmac, signJwt } from './jwt'

const MONO = { input: { fontFamily: 'var(--mantine-font-family-monospace)', fontSize: 13 } }
const PART_COLORS = ['red', 'violet', 'cyan']

const now = (): number => Math.floor(Date.now() / 1000)

const DEFAULT_PAYLOAD = (): string =>
  JSON.stringify({ sub: '1234567890', name: 'Jane Doe', iat: now(), exp: now() + 3600 }, null, 2)

/** Claim shortcuts: each sets one field of the payload and keeps the rest. */
const CLAIM_BUTTONS: [string, (p: Record<string, unknown>) => Record<string, unknown>][] = [
  ['iat = now', (p) => ({ ...p, iat: now() })],
  ['nbf = now', (p) => ({ ...p, nbf: now() })],
  ['exp +15 min', (p) => ({ ...p, exp: now() + 900 })],
  ['exp +1 h', (p) => ({ ...p, exp: now() + 3600 })],
  ['exp +1 day', (p) => ({ ...p, exp: now() + 86400 })],
  ['exp +30 days', (p) => ({ ...p, exp: now() + 30 * 86400 })],
  ['jti', (p) => ({ ...p, jti: crypto.randomUUID() })]
]

function parseObject(text: string, what: string): Record<string, unknown> {
  let v: unknown
  try {
    v = JSON.parse(text)
  } catch (err) {
    throw new Error(`${what}: ${(err as Error).message}`, { cause: err })
  }
  if (!v || typeof v !== 'object' || Array.isArray(v))
    throw new Error(`${what} must be a JSON object`)
  return v as Record<string, unknown>
}

/** Builds and signs a JWT from header and payload JSON, locally with WebCrypto. */
export default function JwtEncoder({
  onOpen
}: {
  onOpen: (token: string) => void
}): React.JSX.Element {
  const [alg, setAlg] = useState<string>('HS256')
  const [header, setHeader] = useState(JSON.stringify({ alg: 'HS256', typ: 'JWT' }, null, 2))
  const [payload, setPayload] = useState(DEFAULT_PAYLOAD)
  const [key, setKey] = useState('')
  const [secretBase64, setSecretBase64] = useState(false)
  const [publicPem, setPublicPem] = useState('')
  const [token, setToken] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Re-sign whenever anything changes; a stale result is dropped.
  useEffect(() => {
    let stale = false
    ;(async () => {
      try {
        const h = parseObject(header, 'Header')
        const p = parseObject(payload, 'Payload')
        const tok = await signJwt(h, p, { key, secretBase64 })
        if (!stale) {
          setToken(tok)
          setError('')
        }
      } catch (err) {
        if (!stale) {
          setToken('')
          setError((err as Error).message)
        }
      }
    })()
    return () => {
      stale = true
    }
  }, [header, payload, key, secretBase64])

  const changeAlg = (next: string): void => {
    setAlg(next)
    try {
      setHeader(JSON.stringify({ ...parseObject(header, 'Header'), alg: next }, null, 2))
    } catch {
      setHeader(JSON.stringify({ alg: next, typ: 'JWT' }, null, 2))
    }
    // A key for one family is useless for another.
    if (isHmac(next) !== isHmac(alg) || (!isHmac(next) && next.slice(0, 2) !== alg.slice(0, 2))) {
      setKey('')
      setPublicPem('')
    }
  }

  const applyClaim = (f: (p: Record<string, unknown>) => Record<string, unknown>): void => {
    try {
      setPayload(JSON.stringify(f(parseObject(payload, 'Payload')), null, 2))
    } catch (err) {
      setError((err as Error).message)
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
      <Group align="end">
        <Select
          label={t('Algorithm')}
          w={140}
          data={[...ALGORITHMS]}
          value={alg}
          onChange={(v) => v && changeAlg(v)}
          allowDeselect={false}
        />
        <Text size="xs" c="dimmed" pb={8}>
          {t('Signed locally; nothing leaves this computer.')}
        </Text>
      </Group>

      <SimpleGrid cols={{ base: 1, md: 2 }}>
        <Textarea
          label={t('Header')}
          autosize
          minRows={4}
          maxRows={12}
          styles={MONO}
          value={header}
          onChange={(e) => setHeader(e.currentTarget.value)}
        />
        <Stack gap={6}>
          <Textarea
            label={t('Payload')}
            autosize
            minRows={6}
            maxRows={16}
            styles={MONO}
            value={payload}
            onChange={(e) => setPayload(e.currentTarget.value)}
          />
          <Group gap={4}>
            {CLAIM_BUTTONS.map(([label, f]) => (
              <Badge
                key={label}
                variant="light"
                style={{ cursor: 'pointer' }}
                tt="none"
                onClick={() => applyClaim(f)}
              >
                {label}
              </Badge>
            ))}
          </Group>
        </Stack>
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
              <Button
                size="xs"
                variant="default"
                rightSection={<IconArrowRight size={14} />}
                onClick={() => onOpen(token)}
              >
                {t('Open in decoder')}
              </Button>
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
