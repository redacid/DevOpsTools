import { useSaved } from '../../saved'
import { t } from '../../i18n'
import { useMemo, useState } from 'react'
import {
  ActionIcon,
  Alert,
  Badge,
  Box,
  Card,
  Checkbox,
  Group,
  ScrollArea,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  Tooltip
} from '@mantine/core'
import { IconArrowsLeftRight } from '@tabler/icons-react'
import { diffLines, normalizeStructured, stats, type DiffLine } from './diff'

const LEFT = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 2
  template:
    spec:
      containers:
        - name: web
          image: nginx:1.27
          ports:
            - containerPort: 80`

const RIGHT = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
  labels:
    app: web
spec:
  replicas: 3
  template:
    spec:
      containers:
        - name: web
          image: nginx:1.29
          ports:
            - containerPort: 80`

const BG = {
  add: 'var(--mantine-color-green-light)',
  del: 'var(--mantine-color-red-light)',
  same: undefined
}
const SIGN = { add: '+', del: '−', same: ' ' }
const MONO = { input: { fontFamily: 'var(--mantine-font-family-monospace)', fontSize: 13 } }

function Num({ n }: { n?: number }): React.JSX.Element {
  return (
    <Text
      span
      ff="monospace"
      fz="xs"
      c="dimmed"
      w={36}
      ta="right"
      style={{ flexShrink: 0, userSelect: 'none' }}
    >
      {n ?? ''}
    </Text>
  )
}

function Line({ l, nums }: { l?: DiffLine; nums: (number | undefined)[] }): React.JSX.Element {
  return (
    <Group
      gap={6}
      wrap="nowrap"
      bg={l ? BG[l.op] : 'var(--mantine-color-default-hover)'}
      px={4}
      mih={20}
    >
      {nums.map((n, i) => (
        <Num key={i} n={n} />
      ))}
      <Text span ff="monospace" fz="xs" c={l?.op === 'same' ? 'dimmed' : undefined} w={10}>
        {l ? SIGN[l.op] : ''}
      </Text>
      <Text span ff="monospace" fz="sm" style={{ whiteSpace: 'pre', userSelect: 'text' }}>
        {l?.text ?? ''}
      </Text>
    </Group>
  )
}

/** Pairs deletions with additions so changed lines sit side by side. */
function sideBySide(lines: DiffLine[]): [DiffLine | undefined, DiffLine | undefined][] {
  const rows: [DiffLine | undefined, DiffLine | undefined][] = []
  for (let i = 0; i < lines.length;) {
    if (lines[i].op === 'same') {
      rows.push([lines[i], lines[i]])
      i++
      continue
    }
    const dels: DiffLine[] = []
    const adds: DiffLine[] = []
    while (i < lines.length && lines[i].op !== 'same') {
      ;(lines[i].op === 'del' ? dels : adds).push(lines[i])
      i++
    }
    for (let k = 0; k < Math.max(dels.length, adds.length); k++) rows.push([dels[k], adds[k]])
  }
  return rows
}

export default function DiffPage(): React.JSX.Element {
  const [left, setLeft] = useState(LEFT)
  const [right, setRight] = useState(RIGHT)
  const [mode, setMode] = useSaved<'text' | 'data'>('Diff.mode', 'text')
  const [view, setView] = useSaved<'unified' | 'split'>('Diff.view', 'split')
  const [ignoreWs, setIgnoreWs] = useSaved('Diff.ignoreWs', false)

  const { lines, error } = useMemo(() => {
    try {
      const [a, b] =
        mode === 'data' ? [normalizeStructured(left), normalizeStructured(right)] : [left, right]
      const key = ignoreWs ? (s: string): string => s.replace(/\s+/g, ' ').trim() : undefined
      return { lines: diffLines(a.split('\n'), b.split('\n'), key), error: '' }
    } catch (err) {
      return { lines: [], error: (err as Error).message }
    }
  }, [left, right, mode, ignoreWs])

  const { added, removed } = stats(lines)

  return (
    <Stack>
      <Group>
        <SegmentedControl
          value={mode}
          onChange={(v) => setMode(v as 'text' | 'data')}
          data={[
            { value: 'text', label: t('Text') },
            { value: 'data', label: t('JSON / YAML data') }
          ]}
        />
        <SegmentedControl
          value={view}
          onChange={(v) => setView(v as 'unified' | 'split')}
          data={[
            { value: 'split', label: t('Side by side') },
            { value: 'unified', label: t('Unified') }
          ]}
        />
        <Checkbox
          label={t('Ignore whitespace')}
          checked={ignoreWs}
          onChange={(e) => setIgnoreWs(e.currentTarget.checked)}
        />
        {mode === 'data' && (
          <Text size="xs" c="dimmed">
            {t("Compares the data: key order, quoting and indentation don't count")}
          </Text>
        )}
      </Group>

      <Group align="start" wrap="nowrap" gap="xs">
        <Textarea
          style={{ flex: 1 }}
          label={t('Original')}
          autosize
          minRows={8}
          maxRows={16}
          styles={MONO}
          value={left}
          onChange={(e) => setLeft(e.currentTarget.value)}
        />
        <Tooltip label={t('Swap')}>
          <ActionIcon
            variant="default"
            mt={28}
            onClick={() => {
              setLeft(right)
              setRight(left)
            }}
            aria-label={t('Swap')}
          >
            <IconArrowsLeftRight size={16} />
          </ActionIcon>
        </Tooltip>
        <Textarea
          style={{ flex: 1 }}
          label={t('Changed')}
          autosize
          minRows={8}
          maxRows={16}
          styles={MONO}
          value={right}
          onChange={(e) => setRight(e.currentTarget.value)}
        />
      </Group>

      {error ? (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      ) : (
        <Card withBorder p={0}>
          <Group p="xs" gap="xs">
            <Badge color="green" variant="light">
              +{added}
            </Badge>
            <Badge color="red" variant="light">
              −{removed}
            </Badge>
            {added + removed === 0 && (
              <Text size="sm" c="dimmed">
                {t('No differences')}
              </Text>
            )}
          </Group>
          <ScrollArea.Autosize mah="60vh">
            {view === 'unified' ? (
              <Box>
                {lines.map((l, i) => (
                  <Line
                    key={i}
                    l={l}
                    nums={['a' in l ? l.a : undefined, 'b' in l ? l.b : undefined]}
                  />
                ))}
              </Box>
            ) : (
              <SimpleGrid cols={2} spacing={0}>
                {sideBySide(lines).map(([a, b], i) => [
                  <Line key={`a${i}`} l={a} nums={[a && 'a' in a ? a.a : undefined]} />,
                  <Line key={`b${i}`} l={b} nums={[b && 'b' in b ? b.b : undefined]} />
                ])}
              </SimpleGrid>
            )}
          </ScrollArea.Autosize>
        </Card>
      )}
    </Stack>
  )
}
