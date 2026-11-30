import { useSaved } from '../../saved'
import { t } from '../../i18n'
import { useMemo, useState } from 'react'
import {
  ActionIcon,
  Alert,
  Button,
  Checkbox,
  CopyButton,
  Group,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Tooltip,
  useComputedColorScheme
} from '@mantine/core'
import { IconArrowsExchange } from '@tabler/icons-react'
import CodeMirror, { EditorView, type Extension } from '@uiw/react-codemirror'
import { json } from '@codemirror/lang-json'
import { yaml } from '@codemirror/lang-yaml'
import { xml } from '@codemirror/lang-xml'
import { StreamLanguage } from '@codemirror/language'
import { properties } from '@codemirror/legacy-modes/mode/properties'
import { toml } from '@codemirror/legacy-modes/mode/toml'
import { convert, FORMAT_LABELS, type ConvertOptions, type Format } from './convert'

const FORMATS = Object.entries(FORMAT_LABELS).map(([value, label]) => ({ value, label }))

const tomlLang = (): Extension => StreamLanguage.define(toml)
const propertiesLang = (): Extension => StreamLanguage.define(properties)
const plain = (): Extension => []

const LANG: Record<Format, () => Extension> = {
  json,
  jsonl: json,
  yaml,
  xml,
  toml: tomlLang,
  ini: propertiesLang,
  env: propertiesLang,
  csv: plain,
  tsv: plain
}

const SAMPLE = `{
  "apiVersion": "v1",
  "kind": "Service",
  "metadata": { "name": "web", "labels": { "app": "web" } },
  "spec": { "ports": [{ "port": 80, "targetPort": 8080 }] }
}`

function Editor(props: {
  label: string
  format: Format
  value: string
  onChange?: (v: string) => void
  wrap: boolean
}): React.JSX.Element {
  const scheme = useComputedColorScheme('dark')
  const extensions = useMemo(
    () => [LANG[props.format](), ...(props.wrap ? [EditorView.lineWrapping] : [])],
    [props.format, props.wrap]
  )
  return (
    <Stack gap={4}>
      <Text size="sm" fw={500}>
        {props.label}
      </Text>
      <CodeMirror
        value={props.value}
        onChange={props.onChange}
        readOnly={!props.onChange}
        theme={scheme}
        extensions={extensions}
        height="calc(100vh - 270px)"
        style={{ fontSize: 13, border: '1px solid var(--mantine-color-default-border)' }}
      />
    </Stack>
  )
}

export default function FormatConverterPage(): React.JSX.Element {
  const [input, setInput] = useState(SAMPLE)
  const [from, setFrom] = useSaved<Format>('FormatConverter.from', 'json')
  const [to, setTo] = useSaved<Format>('FormatConverter.to', 'yaml')
  const [opts, setOpts] = useSaved<ConvertOptions>('FormatConverter.opts', {
    indent: 2,
    compact: false,
    sortKeys: false,
    xmlDeclaration: true
  })
  const [wrap, setWrap] = useSaved('FormatConverter.wrap', false)
  const set = (patch: Partial<ConvertOptions>): void => setOpts((o) => ({ ...o, ...patch }))

  // Same input/output format still runs: it validates and reformats (indent, sort, compact).
  const { output, error } = useMemo(() => {
    try {
      return { output: convert(input, from, to, opts), error: '' }
    } catch (err) {
      return { output: '', error: (err as Error).message }
    }
  }, [input, from, to, opts])

  const swap = (): void => {
    setInput(output)
    setFrom(to)
    setTo(from)
  }

  return (
    <Stack gap="sm">
      <Group gap="lg">
        <Select
          w={110}
          data={FORMATS}
          value={from}
          onChange={(v) => v && setFrom(v as Format)}
          allowDeselect={false}
          aria-label={t('Input format')}
        />
        <Tooltip label={t('Use output as input')}>
          <ActionIcon variant="light" disabled={!output} onClick={swap} aria-label={t('Swap')}>
            <IconArrowsExchange size={18} />
          </ActionIcon>
        </Tooltip>
        <Select
          w={110}
          data={FORMATS}
          value={to}
          onChange={(v) => v && setTo(v as Format)}
          allowDeselect={false}
          aria-label={t('Output format')}
        />
        <Select
          w={110}
          size="xs"
          data={['2', '4']}
          value={String(opts.indent)}
          onChange={(v) => v && set({ indent: Number(v) })}
          leftSection={<Text size="xs">{t('Indent')}</Text>}
          leftSectionWidth={50}
          allowDeselect={false}
        />
        <Checkbox
          size="xs"
          label={t('Sort keys')}
          checked={opts.sortKeys}
          onChange={(e) => set({ sortKeys: e.currentTarget.checked })}
        />
        {to === 'json' && (
          <Checkbox
            size="xs"
            label={t('Compact')}
            checked={opts.compact}
            onChange={(e) => set({ compact: e.currentTarget.checked })}
          />
        )}
        {to === 'xml' && (
          <Checkbox
            size="xs"
            label={t('XML declaration')}
            checked={opts.xmlDeclaration}
            onChange={(e) => set({ xmlDeclaration: e.currentTarget.checked })}
          />
        )}
        <Checkbox
          size="xs"
          label={t('Wrap lines')}
          checked={wrap}
          onChange={(e) => setWrap(e.currentTarget.checked)}
        />
      </Group>

      {error && (
        <Alert color="red" p="xs" style={{ whiteSpace: 'pre-wrap', fontFamily: 'monospace' }}>
          {error}
        </Alert>
      )}

      <SimpleGrid cols={2}>
        <Editor label={t('Input')} format={from} value={input} onChange={setInput} wrap={wrap} />
        <Editor label={t('Output')} format={to} value={output} wrap={wrap} />
      </SimpleGrid>

      <Group>
        <CopyButton value={output}>
          {({ copied, copy }) => (
            <Button size="xs" variant="light" disabled={!output} onClick={copy}>
              {copied ? 'Copied' : 'Copy output'}
            </Button>
          )}
        </CopyButton>
        <Button size="xs" variant="subtle" color="gray" onClick={() => setInput('')}>
          {t('Clear')}
        </Button>
      </Group>
    </Stack>
  )
}
