import { useSaved } from '../../saved'
import { t } from '../../i18n'
import { useMemo, useState } from 'react'
import {
  ActionIcon,
  Alert,
  Button,
  Card,
  CopyButton,
  Group,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Textarea,
  TextInput,
  Tooltip
} from '@mantine/core'
import { IconArrowsExchange, IconCheck, IconCopy, IconPlus, IconTrash } from '@tabler/icons-react'

const MONO = { input: { fontFamily: 'var(--mantine-font-family-monospace)' } }

type Kind = 'component' | 'uri' | 'form'
const KINDS: { value: Kind; label: string; hint: string }[] = [
  {
    value: 'component',
    label: t('Component'),
    hint: t('encodeURIComponent: for one query value or path segment')
  },
  {
    value: 'uri',
    label: t('Whole URL'),
    hint: t('encodeURI: keeps :/?#&= so the URL still works')
  },
  { value: 'form', label: t('Form'), hint: t('application/x-www-form-urlencoded: spaces become +') }
]

function encode(s: string, k: Kind): string {
  if (k === 'uri') return encodeURI(s)
  const e = encodeURIComponent(s)
  return k === 'form' ? e.replace(/%20/g, '+') : e
}

function decode(s: string, k: Kind): string {
  return k === 'uri' ? decodeURI(s) : decodeURIComponent(k === 'form' ? s.replace(/\+/g, ' ') : s)
}

function Copy({ value }: { value: string }): React.JSX.Element {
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

function EncodeView(): React.JSX.Element {
  const [input, setInput] = useState('name=Jane Doe&q=ключ/value?')
  const [kind, setKind] = useSaved<Kind>('UrlTool.kind', 'component')
  const [dir, setDir] = useSaved<'encode' | 'decode'>('UrlTool.dir', 'encode')
  let output = ''
  let error = ''
  try {
    output = dir === 'encode' ? encode(input, kind) : decode(input, kind)
  } catch (err) {
    error = (err as Error).message
  }
  return (
    <Stack>
      <Group>
        <SegmentedControl
          value={dir}
          onChange={(v) => setDir(v as 'encode' | 'decode')}
          data={['encode', 'decode']}
        />
        <SegmentedControl
          value={kind}
          onChange={(v) => setKind(v as Kind)}
          data={KINDS.map(({ value, label }) => ({ value, label }))}
        />
        <Text size="xs" c="dimmed">
          {KINDS.find((k) => k.value === kind)!.hint}
        </Text>
      </Group>
      <SimpleGrid cols={{ base: 1, md: 2 }}>
        <Textarea
          label={t('Input')}
          autosize
          minRows={6}
          maxRows={20}
          styles={MONO}
          value={input}
          onChange={(e) => setInput(e.currentTarget.value)}
        />
        <Textarea
          label={t('Output')}
          autosize
          minRows={6}
          maxRows={20}
          styles={MONO}
          readOnly
          value={output}
          error={error || undefined}
        />
      </SimpleGrid>
      <Group>
        <Button
          variant="default"
          leftSection={<IconArrowsExchange size={16} />}
          disabled={!output}
          onClick={() => {
            setInput(output)
            setDir(dir === 'encode' ? 'decode' : 'encode')
          }}
        >
          {t('Use output as input')}
        </Button>
      </Group>
    </Stack>
  )
}

function ParseView(): React.JSX.Element {
  const [text, setText] = useState(
    'https://user:pass@api.example.com:8443/v1/items?limit=20&sort=-created&tag=a&tag=b#page-2'
  )
  const { url, error } = useMemo(() => {
    try {
      return { url: new URL(text.trim()), error: '' }
    } catch {
      return {
        url: undefined,
        error: text.trim() ? 'Not an absolute URL (include the scheme, e.g. https://)' : ''
      }
    }
  }, [text])

  const params = url ? [...url.searchParams] : []
  const setParams = (next: [string, string][]): void => {
    if (!url) return
    const u = new URL(url)
    u.search = new URLSearchParams(next).toString()
    setText(u.toString())
  }

  const parts: [string, string][] = url
    ? [
        ['Scheme', url.protocol.replace(/:$/, '')],
        ['User', decodeURIComponent(url.username)],
        ['Password', url.password ? '•'.repeat(8) : ''],
        ['Host', url.hostname],
        [
          'Port',
          url.port ||
            `(default ${url.protocol === 'https:' ? 443 : url.protocol === 'http:' ? 80 : '—'})`
        ],
        ['Path', decodeURIComponent(url.pathname)],
        ['Fragment', decodeURIComponent(url.hash.replace(/^#/, ''))],
        ['Origin', url.origin]
      ]
    : []

  return (
    <Stack>
      <TextInput
        label="URL"
        styles={MONO}
        value={text}
        onChange={(e) => setText(e.currentTarget.value)}
        rightSection={<Copy value={text} />}
      />
      {error && (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      )}
      {url && (
        <SimpleGrid cols={{ base: 1, md: 2 }}>
          <Card withBorder p={0}>
            <Table verticalSpacing={4} fz="sm">
              <Table.Tbody>
                {parts
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <Table.Tr key={k}>
                      <Table.Td c="dimmed" w={100}>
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
          </Card>
          <Card withBorder p="sm">
            <Text size="sm" fw={500} mb="xs">
              {t('Query parameters (editing rebuilds the URL)')}
            </Text>
            <Stack gap={4}>
              {params.map(([k, v], i) => (
                <Group key={i} gap={4} wrap="nowrap">
                  <TextInput
                    size="xs"
                    w={140}
                    styles={MONO}
                    value={k}
                    onChange={(e) =>
                      setParams(params.map((p, j) => (j === i ? [e.currentTarget.value, p[1]] : p)))
                    }
                  />
                  <TextInput
                    size="xs"
                    style={{ flex: 1 }}
                    styles={MONO}
                    value={v}
                    onChange={(e) =>
                      setParams(params.map((p, j) => (j === i ? [p[0], e.currentTarget.value] : p)))
                    }
                  />
                  <ActionIcon
                    variant="subtle"
                    color="red"
                    size="sm"
                    onClick={() => setParams(params.filter((_, j) => j !== i))}
                    aria-label={t('Remove')}
                  >
                    <IconTrash size={14} />
                  </ActionIcon>
                </Group>
              ))}
              <Group>
                <Button
                  size="xs"
                  variant="light"
                  leftSection={<IconPlus size={14} />}
                  onClick={() => setParams([...params, ['key', 'value']])}
                >
                  {t('Add parameter')}
                </Button>
              </Group>
            </Stack>
          </Card>
        </SimpleGrid>
      )}
    </Stack>
  )
}

export default function UrlToolPage(): React.JSX.Element {
  const [view, setView] = useSaved('UrlTool.view', 'encode')
  return (
    <Stack maw={1100}>
      <SegmentedControl
        w={300}
        value={view}
        onChange={setView}
        data={[
          { value: 'encode', label: t('Encode / decode') },
          { value: 'parse', label: t('Parse & build') }
        ]}
      />
      {view === 'encode' ? <EncodeView /> : <ParseView />}
    </Stack>
  )
}
