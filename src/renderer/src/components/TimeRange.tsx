import { Box, Group, Text, Tooltip } from '@mantine/core'
import { dateTime } from '../time'

const fmt = (t: number): string => `${dateTime(t, { timeZone: 'UTC', seconds: false })} UTC`

interface Props {
  start: number
  end: number
  now: number
  /** Mantine colour of the elapsed part. */
  color: string
  startLabel?: string
  endLabel?: string
}

/** A start → end bar with the elapsed part filled and "now" marked; now may lie outside. */
export default function TimeRange(props: Props): React.JSX.Element {
  const { start, end, now, color, startLabel = 'from', endLabel = 'until' } = props
  const lo = Math.min(start, now)
  const hi = Math.max(end, now)
  const at = (t: number): string => `${((t - lo) / (hi - lo || 1)) * 100}%`
  return (
    <Box>
      <Box pos="relative" h={24}>
        <Box
          pos="absolute"
          top={8}
          h={8}
          style={{
            left: at(start),
            width: `calc(${at(end)} - ${at(start)})`,
            borderRadius: 4,
            background: 'var(--mantine-color-default-border)'
          }}
        />
        <Box
          pos="absolute"
          top={8}
          h={8}
          style={{
            left: at(start),
            width: `calc(${at(Math.min(Math.max(now, start), end))} - ${at(start)})`,
            borderRadius: 4,
            background: `var(--mantine-color-${color}-filled)`
          }}
        />
        <Tooltip label={`Now ${fmt(now)}`}>
          <Box
            pos="absolute"
            top={2}
            w={4}
            h={20}
            style={{
              left: `calc(${at(now)} - 2px)`,
              background: 'var(--mantine-color-orange-filled)',
              borderRadius: 2
            }}
          />
        </Tooltip>
      </Box>
      <Group justify="space-between" fz="xs" ff="monospace">
        <Text inherit c="dimmed">
          {startLabel} {fmt(start)}
        </Text>
        <Text inherit c="dimmed">
          {endLabel} {fmt(end)}
        </Text>
      </Group>
    </Box>
  )
}
