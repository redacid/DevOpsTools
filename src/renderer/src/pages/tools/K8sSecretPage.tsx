import { useMemo, useState } from 'react'
import { t } from '../../i18n'
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  Code,
  CopyButton,
  Group,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Table,
  Text,
  Textarea,
  TextInput,
  Title,
  Tooltip
} from '@mantine/core'
import { IconCheck, IconCopy, IconEye, IconEyeOff, IconPlus, IconTrash } from '@tabler/icons-react'
import { buildSecret, decodeSecrets, type SecretEntry } from './k8ssecret'

const SAMPLE = `apiVersion: v1
kind: Secret
metadata:
  name: db-credentials
  namespace: prod
type: Opaque
data:
  username: YWRtaW4=
  password: UzNjcjN0LVBAc3N3MHJk
  url: cG9zdGdyZXM6Ly9hZG1pbkBkYi5wcm9kOjU0MzIvYXBw`

const TYPES = [
  'Opaque',
  'kubernetes.io/tls',
  'kubernetes.io/dockerconfigjson',
  'kubernetes.io/basic-auth',
  'kubernetes.io/ssh-auth',
  'kubernetes.io/service-account-token'
]

const MONO = { input: { fontFamily: 'var(--mantine-font-family-monospace)' } }

function Copy({ value, label = 'Copy' }: { value: string; label?: string }): React.JSX.Element {
  return (
    <CopyButton value={value}>
      {({ copied, copy }) => (
        <Tooltip label={copied ? 'Copied' : label}>
          <ActionIcon variant="subtle" size="sm" onClick={copy}>
            {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
          </ActionIcon>
        </Tooltip>
      )}
    </CopyButton>
  )
}

function EntryRow({ e, reveal }: { e: SecretEntry; reveal: boolean }): React.JSX.Element {
  const [show, setShow] = useState(false)
  const visible = reveal || show
  return (
    <Table.Tr>
      <Table.Td ff="monospace" w={200} style={{ wordBreak: 'break-all' }}>
        {e.key}
        {e.source === 'stringData' && (
          <Badge size="xs" variant="light" ml={6}>
            stringData
          </Badge>
        )}
      </Table.Td>
      <Table.Td>
        {e.text === undefined ? (
          <Text size="sm" c="dimmed">
            binary, {e.size} bytes
          </Text>
        ) : (
          <Text
            ff="monospace"
            size="sm"
            style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', userSelect: 'text' }}
          >
            {visible ? e.text : '•'.repeat(Math.min(24, Math.max(6, e.text.length)))}
          </Text>
        )}
      </Table.Td>
      <Table.Td w={100}>
        <Group gap={2} wrap="nowrap">
          {e.text !== undefined && !reveal && (
            <ActionIcon variant="subtle" size="sm" color="gray" onClick={() => setShow((s) => !s)}>
              {show ? <IconEyeOff size={14} /> : <IconEye size={14} />}
            </ActionIcon>
          )}
          {e.text !== undefined && <Copy value={e.text} label={t('Copy value')} />}
          <Copy value={e.base64} label={t('Copy base64')} />
        </Group>
      </Table.Td>
    </Table.Tr>
  )
}

function DecodeView(): React.JSX.Element {
  const [text, setText] = useState(SAMPLE)
  const [reveal, setReveal] = useState(false)
  const { secrets, error } = useMemo(() => {
    try {
      return { secrets: decodeSecrets(text), error: '' }
    } catch (err) {
      return { secrets: [], error: (err as Error).message }
    }
  }, [text])
  return (
    <Stack>
      <Textarea
        label={t('Secret manifest')}
        description={t(
          'YAML or JSON, several documents, or the output of kubectl get secret -o yaml'
        )}
        autosize
        minRows={6}
        maxRows={16}
        styles={MONO}
        value={text}
        onChange={(e) => setText(e.currentTarget.value)}
      />
      <Switch
        label={t('Show all values')}
        checked={reveal}
        onChange={(e) => setReveal(e.currentTarget.checked)}
      />
      {error && (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      )}
      {secrets.map((s, i) => (
        <Card key={i} withBorder p={0}>
          <Group p="sm" gap="xs">
            <Title order={6}>{s.name}</Title>
            {s.namespace && (
              <Badge variant="default" tt="none">
                ns {s.namespace}
              </Badge>
            )}
            <Badge variant="light" tt="none">
              {s.type}
            </Badge>
            <Text size="xs" c="dimmed">
              {s.entries.length} key{s.entries.length === 1 ? '' : 's'}
            </Text>
          </Group>
          <Table verticalSpacing={4}>
            <Table.Tbody>
              {s.entries.map((e) => (
                <EntryRow key={e.source + e.key} e={e} reveal={reveal} />
              ))}
            </Table.Tbody>
          </Table>
        </Card>
      ))}
    </Stack>
  )
}

function CreateView(): React.JSX.Element {
  const [name, setName] = useState('my-secret')
  const [namespace, setNamespace] = useState('')
  const [type, setType] = useState<string | null>('Opaque')
  const [entries, setEntries] = useState([{ key: 'API_TOKEN', value: '' }])

  const { yaml, error } = useMemo(() => {
    try {
      return { yaml: buildSecret({ name, namespace, type: type ?? 'Opaque', entries }), error: '' }
    } catch (err) {
      return { yaml: '', error: (err as Error).message }
    }
  }, [name, namespace, type, entries])

  const setEntry = (i: number, patch: Partial<{ key: string; value: string }>): void =>
    setEntries((cur) => cur.map((e, j) => (j === i ? { ...e, ...patch } : e)))

  return (
    <Stack>
      <Group align="end">
        <TextInput
          label={t('Name')}
          w={220}
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
        />
        <TextInput
          label={t('Namespace')}
          placeholder={t('(current)')}
          w={180}
          value={namespace}
          onChange={(e) => setNamespace(e.currentTarget.value)}
        />
        <Select
          label={t('Type')}
          w={280}
          data={TYPES}
          value={type}
          onChange={setType}
          allowDeselect={false}
        />
      </Group>
      <Stack gap={6}>
        {entries.map((e, i) => (
          <Group key={i} align="start" wrap="nowrap">
            <TextInput
              placeholder={t('key')}
              w={220}
              styles={MONO}
              value={e.key}
              onChange={(ev) => setEntry(i, { key: ev.currentTarget.value })}
            />
            <Textarea
              placeholder={t('value (plain text)')}
              style={{ flex: 1 }}
              autosize
              minRows={1}
              maxRows={8}
              styles={MONO}
              value={e.value}
              onChange={(ev) => setEntry(i, { value: ev.currentTarget.value })}
            />
            <ActionIcon
              variant="subtle"
              color="red"
              mt={6}
              onClick={() => setEntries((cur) => cur.filter((_, j) => j !== i))}
              aria-label={t('Remove')}
            >
              <IconTrash size={16} />
            </ActionIcon>
          </Group>
        ))}
        <Group>
          <Button
            size="xs"
            variant="light"
            leftSection={<IconPlus size={14} />}
            onClick={() => setEntries((cur) => [...cur, { key: '', value: '' }])}
          >
            {t('Add key')}
          </Button>
        </Group>
      </Stack>
      {error ? (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      ) : (
        <Card withBorder p="sm">
          <Group justify="space-between" mb={4}>
            <Text size="sm" fw={500}>
              {t('Manifest')}
            </Text>
            <Copy value={yaml} label={t('Copy YAML')} />
          </Group>
          <Code block style={{ userSelect: 'text' }}>
            {yaml}
          </Code>
          <Text size="xs" c="dimmed" mt="xs">
            {t('Apply with')} <Code>kubectl apply -f secret.yaml</Code>. base64 is encoding, not
            encryption: keep the file out of git.
          </Text>
        </Card>
      )}
    </Stack>
  )
}

export default function K8sSecretPage(): React.JSX.Element {
  const [mode, setMode] = useState<'decode' | 'create'>('decode')
  return (
    <Stack maw={1000}>
      <SegmentedControl
        w={260}
        value={mode}
        onChange={(v) => setMode(v as 'decode' | 'create')}
        data={[
          { value: 'decode', label: t('Decode') },
          { value: 'create', label: t('Create') }
        ]}
      />
      {mode === 'decode' ? <DecodeView /> : <CreateView />}
    </Stack>
  )
}
