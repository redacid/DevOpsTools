import { useMemo, useState } from 'react'
import {
  ActionIcon,
  Alert,
  Button,
  Checkbox,
  CopyButton,
  Group,
  SegmentedControl,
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
import { convert, type ConvertOptions, type Format } from './convert'

const FORMATS = [
  { value: 'json', label: 'JSON' },
  { value: 'jsonl', label: 'JSONL' },
  { value: 'yaml', label: 'YAML' },
  { value: 'xml', label: 'XML' }
]

const LANG: Record<Format, () => Extension> = { json, jsonl: json, yaml, xml }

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

export default function JsonConverterPage(): React.JSX.Element {
  const [input, setInput] = useState(SAMPLE)
  const [from, setFrom] = useState<Format>('json')
  const [to, setTo] = useState<Format>('yaml')
  const [opts, setOpts] = useState<ConvertOptions>({
    indent: 2,
    compact: false,
    sortKeys: false,
    xmlDeclaration: true
  })
  const [wrap, setWrap] = useState(false)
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
        <SegmentedControl data={FORMATS} value={from} onChange={(v) => setFrom(v as Format)} />
        <Tooltip label="Use output as input">
          <ActionIcon variant="light" disabled={!output} onClick={swap} aria-label="Swap">
            <IconArrowsExchange size={18} />
          </ActionIcon>
        </Tooltip>
        <SegmentedControl data={FORMATS} value={to} onChange={(v) => setTo(v as Format)} />
        <Select
          w={110}
          size="xs"
          data={['2', '4']}
          value={String(opts.indent)}
          onChange={(v) => v && set({ indent: Number(v) })}
          leftSection={<Text size="xs">Indent</Text>}
          leftSectionWidth={50}
          allowDeselect={false}
        />
        <Checkbox
          size="xs"
          label="Sort keys"
          checked={opts.sortKeys}
          onChange={(e) => set({ sortKeys: e.currentTarget.checked })}
        />
        {to === 'json' && (
          <Checkbox
            size="xs"
            label="Compact"
            checked={opts.compact}
            onChange={(e) => set({ compact: e.currentTarget.checked })}
          />
        )}
        {to === 'xml' && (
          <Checkbox
            size="xs"
            label="XML declaration"
            checked={opts.xmlDeclaration}
            onChange={(e) => set({ xmlDeclaration: e.currentTarget.checked })}
          />
        )}
        <Checkbox
          size="xs"
          label="Wrap lines"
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
        <Editor label="Input" format={from} value={input} onChange={setInput} wrap={wrap} />
        <Editor label="Output" format={to} value={output} wrap={wrap} />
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
          Clear
        </Button>
      </Group>
    </Stack>
  )
}
