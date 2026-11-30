import { useState } from 'react'
import { t } from '../../i18n'
import {
  ActionIcon,
  Alert,
  Button,
  Card,
  Checkbox,
  Code,
  CopyButton,
  Group,
  NumberInput,
  Progress,
  SegmentedControl,
  Slider,
  Stack,
  Text,
  TextInput,
  Title,
  Tooltip
} from '@mantine/core'
import { IconCheck, IconCopy, IconRefresh } from '@tabler/icons-react'
import { ipcError } from '../../ipcError'
import {
  entropyBits,
  password,
  randomSecret,
  strength,
  uuidv7,
  type PasswordOptions,
  type SecretEncoding
} from './generators'

function CopyIcon({ value }: { value: string }): React.JSX.Element {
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

/** One generated value per line with a copy button. */
function Values({ values }: { values: string[] }): React.JSX.Element {
  return (
    <Stack gap={2}>
      {values.map((v, i) => (
        <Group key={i} gap={4} wrap="nowrap">
          <Text
            ff="monospace"
            size="sm"
            style={{ flex: 1, wordBreak: 'break-all', userSelect: 'text' }}
          >
            {v}
          </Text>
          <CopyIcon value={v} />
        </Group>
      ))}
    </Stack>
  )
}

const generate = <T,>(n: number, f: () => T): T[] => Array.from({ length: n }, f)

function PasswordCard(): React.JSX.Element {
  const [o, setO] = useState<PasswordOptions>({
    length: 24,
    lower: true,
    upper: true,
    digits: true,
    symbols: true,
    noAmbiguous: false
  })
  const [count, setCount] = useState(5)
  const make = (opts: PasswordOptions, n: number): { values: string[]; error: string } => {
    try {
      return { values: generate(n, () => password(opts)), error: '' }
    } catch (err) {
      return { values: [], error: (err as Error).message }
    }
  }
  const [out, setOut] = useState(() => make(o, count))
  const update = (next: Partial<PasswordOptions>, n = count): void => {
    const opts = { ...o, ...next }
    setO(opts)
    setOut(make(opts, n))
  }
  const bits = entropyBits(o)
  const s = strength(bits)

  return (
    <Card withBorder p="sm">
      <Group justify="space-between" mb="xs">
        <Title order={6}>{t('Passwords')}</Title>
        <Button
          size="xs"
          variant="light"
          leftSection={<IconRefresh size={14} />}
          onClick={() => setOut(make(o, count))}
        >
          {t('Regenerate')}
        </Button>
      </Group>
      <Stack gap="xs">
        <Group align="end" gap="lg">
          <Stack gap={2} style={{ flex: 1 }} miw={200}>
            <Text size="sm">Length {o.length}</Text>
            <Slider
              min={4}
              max={128}
              value={o.length}
              onChange={(length) => update({ length })}
              label={null}
            />
          </Stack>
          <NumberInput
            label={t('How many')}
            w={100}
            min={1}
            max={50}
            value={count}
            onChange={(v) => {
              const n = Math.min(50, Math.max(1, Number(v) || 1))
              setCount(n)
              setOut(make(o, n))
            }}
          />
        </Group>
        <Group gap="md">
          {(
            [
              ['lower', 'a–z'],
              ['upper', 'A–Z'],
              ['digits', '0–9'],
              ['symbols', '!@#…'],
              ['noAmbiguous', 'No look-alikes (0 O 1 l I)']
            ] as const
          ).map(([k, label]) => (
            <Checkbox
              key={k}
              label={label}
              checked={o[k]}
              onChange={(e) => update({ [k]: e.currentTarget.checked })}
            />
          ))}
        </Group>
        <Group gap="xs" wrap="nowrap">
          <Progress value={Math.min(100, bits)} color={s.color} style={{ flex: 1 }} />
          <Text size="xs" c={s.color} w={170} ta="right">
            {s.label} · {Math.round(bits)} bits
          </Text>
        </Group>
        {out.error ? (
          <Alert color="red" p="xs">
            {out.error}
          </Alert>
        ) : (
          <Values values={out.values} />
        )}
      </Stack>
    </Card>
  )
}

function UuidCard(): React.JSX.Element {
  const [version, setVersion] = useState<'4' | '7'>('4')
  const make = (v: string): string[] =>
    generate(5, () => (v === '7' ? uuidv7() : crypto.randomUUID()))
  const [values, setValues] = useState(() => make('4'))
  return (
    <Card withBorder p="sm">
      <Group justify="space-between" mb="xs">
        <Group gap="sm">
          <Title order={6}>{t('UUIDs')}</Title>
          <SegmentedControl
            size="xs"
            value={version}
            onChange={(v) => {
              setVersion(v as '4' | '7')
              setValues(make(v))
            }}
            data={[
              { value: '4', label: t('v4 random') },
              { value: '7', label: t('v7 time-ordered') }
            ]}
          />
        </Group>
        <Button
          size="xs"
          variant="light"
          leftSection={<IconRefresh size={14} />}
          onClick={() => setValues(make(version))}
        >
          {t('Regenerate')}
        </Button>
      </Group>
      <Values values={values} />
    </Card>
  )
}

function SecretCard(): React.JSX.Element {
  const [bytes, setBytes] = useState(32)
  const [enc, setEnc] = useState<SecretEncoding>('hex')
  const [value, setValue] = useState(() => randomSecret(32, 'hex'))
  return (
    <Card withBorder p="sm">
      <Group justify="space-between" mb="xs">
        <Title order={6}>{t('Random secret')}</Title>
        <Button
          size="xs"
          variant="light"
          leftSection={<IconRefresh size={14} />}
          onClick={() => setValue(randomSecret(bytes, enc))}
        >
          {t('Regenerate')}
        </Button>
      </Group>
      <Group align="end" mb="xs">
        <NumberInput
          label={t('Bytes')}
          w={100}
          min={4}
          max={256}
          value={bytes}
          onChange={(v) => {
            const n = Math.min(256, Math.max(4, Number(v) || 4))
            setBytes(n)
            setValue(randomSecret(n, enc))
          }}
        />
        <SegmentedControl
          value={enc}
          onChange={(v) => {
            setEnc(v as SecretEncoding)
            setValue(randomSecret(bytes, v as SecretEncoding))
          }}
          data={['hex', 'base64', 'base64url']}
        />
        <Text size="xs" c="dimmed">
          Like{' '}
          <Code>
            openssl rand -{enc === 'hex' ? 'hex' : 'base64'} {bytes}
          </Code>
        </Text>
      </Group>
      <Values values={[value]} />
    </Card>
  )
}

function SshKeyCard(): React.JSX.Element {
  const [comment, setComment] = useState('')
  const [key, setKey] = useState<{ publicKey: string; privateKey: string; fingerprint: string }>()
  const [error, setError] = useState<string>()
  const run = async (): Promise<void> => {
    try {
      setError(undefined)
      setKey(await window.api.ssh.generate(comment.trim()))
    } catch (err) {
      setError(ipcError(err))
    }
  }
  return (
    <Card withBorder p="sm">
      <Title order={6} mb="xs">
        {t('SSH key (Ed25519)')}
      </Title>
      <Group align="end" mb="xs">
        <TextInput
          label={t('Comment')}
          placeholder="user@host"
          w={260}
          value={comment}
          onChange={(e) => setComment(e.currentTarget.value)}
        />
        <Button variant="light" onClick={run}>
          {t('Generate')}
        </Button>
      </Group>
      {error && (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      )}
      {key && (
        <Stack gap="xs">
          <Text size="xs" c="dimmed">
            {t('Fingerprint')} <Code>{key.fingerprint}</Code>
          </Text>
          <Group justify="space-between">
            <Text size="sm" fw={500}>
              {t('Public key (~/.ssh/id_ed25519.pub, authorized_keys)')}
            </Text>
            <CopyIcon value={key.publicKey} />
          </Group>
          <Code block style={{ wordBreak: 'break-all', whiteSpace: 'pre-wrap' }}>
            {key.publicKey}
          </Code>
          <Group justify="space-between">
            <Text size="sm" fw={500}>
              {t('Private key (~/.ssh/id_ed25519, chmod 600)')}
            </Text>
            <CopyIcon value={key.privateKey} />
          </Group>
          <Code block>{key.privateKey}</Code>
          <Text size="xs" c="dimmed">
            Generated locally without a passphrase; add one with{' '}
            <Code>ssh-keygen -p -f ~/.ssh/id_ed25519</Code>.
          </Text>
        </Stack>
      )}
    </Card>
  )
}

export default function GeneratorsPage(): React.JSX.Element {
  return (
    <Stack maw={1000}>
      <Text size="sm" c="dimmed">
        {t("Everything is generated locally from the system's secure random source.")}
      </Text>
      <PasswordCard />
      <UuidCard />
      <SecretCard />
      <SshKeyCard />
    </Stack>
  )
}
