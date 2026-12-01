import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { Button, Code, Group, ScrollArea, SegmentedControl, Text } from '@mantine/core'
import { dateTime } from '../time'
import type { LogEntry, LogLevel } from '../../../shared/types'

const COLORS: Record<LogLevel, string> = {
  DEBUG: 'dimmed',
  INFO: 'blue',
  WARNING: 'yellow',
  ERROR: 'red'
}
const LEVELS: LogLevel[] = ['DEBUG', 'INFO', 'WARNING', 'ERROR']

export default function LogsPage(): React.JSX.Element {
  const [entries, setEntries] = useState<LogEntry[]>([])
  const [minLevel, setMinLevel] = useState<LogLevel>('DEBUG')

  useEffect(() => {
    window.api.logs.get().then(setEntries)
    return window.api.logs.onEntry((e) => setEntries((prev) => [...prev, e]))
  }, [])

  const visible = entries.filter((e) => LEVELS.indexOf(e.level) >= LEVELS.indexOf(minLevel))

  return (
    <>
      <Group mb="sm" justify="space-between">
        <SegmentedControl
          size="xs"
          data={LEVELS}
          value={minLevel}
          onChange={(v) => setMinLevel(v as LogLevel)}
        />
        <Button
          size="xs"
          variant="light"
          color="red"
          onClick={() => window.api.logs.clear().then(() => setEntries([]))}
        >
          {t('Clear')}
        </Button>
      </Group>
      <ScrollArea h="calc(100vh - 140px)">
        {visible.map((e, i) => (
          <Text key={i} size="xs" ff="monospace" style={{ userSelect: 'text' }}>
            <Text span c="dimmed" inherit>
              {dateTime(e.time, { date: false })}{' '}
            </Text>
            <Text span c={COLORS[e.level]} fw={700} inherit>
              {e.level.padEnd(7)}
            </Text>{' '}
            <Text span fw={600} inherit>
              {e.tag}
            </Text>
            : {e.message}
            {e.error && <Code block>{e.error}</Code>}
          </Text>
        ))}
      </ScrollArea>
    </>
  )
}
