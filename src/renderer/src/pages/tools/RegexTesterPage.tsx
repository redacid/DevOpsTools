import { useSaved } from '../../saved'
import { t } from '../../i18n'
import { useMemo, useState } from 'react'
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Chip,
  Code,
  Group,
  ScrollArea,
  Stack,
  Table,
  Text,
  TextInput,
  Tooltip,
  useComputedColorScheme
} from '@mantine/core'
import { IconWand } from '@tabler/icons-react'
import CodeMirror, {
  Decoration,
  EditorView,
  MatchDecorator,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate
} from '@uiw/react-codemirror'
import { findMatches, generateRegex, KNOWN_PATTERNS } from './regex'

const FLAGS = [
  { value: 'i', label: 'i', hint: t('Ignore case') },
  { value: 'm', label: 'm', hint: t('^ and $ match at line breaks') },
  { value: 's', label: 's', hint: t('. matches newlines') },
  { value: 'u', label: 'u', hint: 'Unicode (\\p{…} classes)' }
]

const SAMPLE = `2025-11-30T10:15:02Z INFO  web-01 GET /api/users 200 12ms
2025-11-30T10:15:03Z WARN  web-02 GET /api/orders 429 3ms
2025-11-30T10:15:07Z ERROR api-01 POST /api/pay 500 840ms`

const MAX_ROWS = 200

const matchTheme = EditorView.baseTheme({
  '.cm-regex-match': {
    backgroundColor: 'rgba(255, 196, 0, 0.35)',
    borderBottom: '2px solid rgba(255, 170, 0, 0.9)'
  }
})

/** Highlights every match of `re` inside the editor. */
function highlight(re: RegExp | undefined): ViewPlugin<{ decorations: DecorationSet }> | [] {
  if (!re) return []
  const decorator = new MatchDecorator({
    regexp: new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'),
    decoration: Decoration.mark({ class: 'cm-regex-match' })
  })
  return ViewPlugin.define(
    (view) => ({
      decorations: decorator.createDeco(view),
      update(u: ViewUpdate) {
        this.decorations = decorator.updateDeco(u, this.decorations)
      }
    }),
    { decorations: (v) => v.decorations }
  )
}

export default function RegexTesterPage(): React.JSX.Element {
  const scheme = useComputedColorScheme('dark')
  const [pattern, setPattern] = useSaved(
    'RegexTester.pattern',
    String.raw`(?<level>INFO|WARN|ERROR)\s+(?<host>[\w-]+)`
  )
  const [flags, setFlags] = useSaved<string[]>('RegexTester.flags', [])
  const [text, setText] = useState(SAMPLE)
  const [capture, setCapture] = useSaved('RegexTester.capture', false)

  const { re, error } = useMemo(() => {
    if (!pattern) return { re: undefined, error: '' }
    try {
      return { re: new RegExp(pattern, ['g', ...flags].join('')), error: '' }
    } catch (err) {
      return { re: undefined, error: (err as Error).message }
    }
  }, [pattern, flags])

  const matches = useMemo(() => (re ? findMatches(re, text) : []), [re, text])
  const extensions = useMemo(() => [matchTheme, highlight(re)], [re])

  // Known patterns that occur in the text, offered as one-click starting points.
  const found = useMemo(
    () =>
      KNOWN_PATTERNS.map((p) => ({
        ...p,
        count: findMatches(new RegExp(p.source, 'g'), text).length
      })).filter((p) => p.count > 0),
    [text]
  )

  const generate = (): void => {
    const g = generateRegex(text, { capture })
    if (!g) return
    setPattern(g.source)
    setFlags([...g.flags].filter((f) => f !== 'g'))
  }

  return (
    <Stack gap="sm">
      <Group align="end" wrap="nowrap">
        <TextInput
          style={{ flex: 1 }}
          label={t('Pattern (JavaScript syntax)')}
          leftSection={<Text c="dimmed">/</Text>}
          rightSection={<Text c="dimmed">/{['g', ...flags].join('')}</Text>}
          rightSectionWidth={60}
          styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)' } }}
          value={pattern}
          onChange={(e) => setPattern(e.currentTarget.value)}
          error={!!error}
        />
        <Chip.Group multiple value={flags} onChange={setFlags}>
          <Group gap={4} pb={6}>
            {FLAGS.map((f) => (
              <Tooltip key={f.value} label={f.hint}>
                <Chip value={f.value} size="xs">
                  {f.label}
                </Chip>
              </Tooltip>
            ))}
          </Group>
        </Chip.Group>
        <Tooltip
          multiline
          w={320}
          label={t(
            'Builds one pattern matching every line. Paste several example lines: text that is the same on all of them stays literal, what differs is generalised. With one line, numbers, dates, IPs etc. are generalised and words kept.'
          )}
        >
          <Button variant="light" leftSection={<IconWand size={16} />} onClick={generate}>
            {t('Generate from text')}
          </Button>
        </Tooltip>
        <Tooltip label={t('Wrap each field that differs between lines in a capture group')}>
          <Checkbox
            size="xs"
            pb={10}
            label={t('Capture')}
            checked={capture}
            onChange={(e) => setCapture(e.currentTarget.checked)}
          />
        </Tooltip>
      </Group>

      {found.length > 0 && (
        <Group gap={6}>
          <Text size="xs" c="dimmed">
            {t('Found in text:')}
          </Text>
          {found.map((p) => (
            <Badge
              key={p.name}
              variant="light"
              style={{ cursor: 'pointer' }}
              onClick={() => setPattern(p.source)}
            >
              {p.name} · {p.count}
            </Badge>
          ))}
        </Group>
      )}

      {error && (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      )}

      <CodeMirror
        value={text}
        onChange={setText}
        theme={scheme}
        extensions={extensions}
        height="260px"
        style={{ fontSize: 13, border: '1px solid var(--mantine-color-default-border)' }}
      />

      <Text size="sm" fw={500}>
        {matches.length >= 1000 ? '1000+' : matches.length} match{matches.length === 1 ? '' : 'es'}
      </Text>
      {matches.length > 0 && (
        <ScrollArea h="calc(100vh - 560px)" mih={120}>
          <Table striped verticalSpacing={2} fz="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th w={40}>#</Table.Th>
                <Table.Th w={70}>{t('Index')}</Table.Th>
                <Table.Th>{t('Match')}</Table.Th>
                <Table.Th>{t('Groups')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {matches.slice(0, MAX_ROWS).map((m, i) => (
                <Table.Tr key={m.index + ':' + i}>
                  <Table.Td>{i + 1}</Table.Td>
                  <Table.Td>{m.index}</Table.Td>
                  <Table.Td>
                    <Code>{m.value || '(empty)'}</Code>
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4}>
                      {m.groups.map((g) => (
                        <Code key={g.name}>
                          {g.name}: {g.value === undefined ? '—' : JSON.stringify(g.value)}
                        </Code>
                      ))}
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </ScrollArea>
      )}
    </Stack>
  )
}
