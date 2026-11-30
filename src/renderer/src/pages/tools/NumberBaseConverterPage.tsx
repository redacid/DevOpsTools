import { useSaved } from '../../saved'
import { t } from '../../i18n'
import {
  ActionIcon,
  Alert,
  CopyButton,
  Group,
  NumberInput,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
  Tooltip,
  UnstyledButton
} from '@mantine/core'
import { IconCheck, IconCopy } from '@tabler/icons-react'
import {
  abs,
  formatBase,
  formatChar,
  formatPerms,
  parseBase,
  parseChar,
  parsePerms
} from './numbase'

const WIDTHS = ['auto', '8', '16', '32', '64', '128']

type Row = {
  id: string
  label: string
  /** Text → value; throws with a user-facing message. */
  parse: (text: string) => bigint
  /** Value → text, with separators when `pretty`; '' when the value has no form in this row. */
  format: (v: bigint, width: number, pretty: boolean) => string
  hint?: string
}

function baseRow(base: number, label: string, prefix: RegExp | null, hint?: string): Row {
  return {
    id: String(base),
    label: `${t(label)} · base ${base}`,
    parse: (t) => parseBase(t, base, prefix),
    // Decimal always shows the plain signed value.
    format: (v, w, pretty) => formatBase(v, base, base === 10 ? 0 : w, pretty),
    hint
  }
}

const FIXED_ROWS: Row[] = [
  baseRow(2, 'Binary', /^0b/i),
  baseRow(8, 'Octal', /^0o/i),
  baseRow(10, 'Decimal', null),
  baseRow(16, 'Hexadecimal', /^0x/i),
  // Same digit alphabet as Kotlin/Java Long.toString(32): 0-9A-V (not RFC 4648 Base32).
  baseRow(32, 'Base 32 (0-9A-V)', null),
  baseRow(36, 'Base 36 (0-9A-Z)', null)
]

const EXTRA_ROWS: Row[] = [
  {
    id: 'perm',
    label: t('Unix permissions (octal 0–7777)'),
    parse: parsePerms,
    format: (v) => formatPerms(v),
    hint: 'rwxr-xr-x'
  },
  {
    id: 'char',
    label: t('Unicode character (code point)'),
    parse: parseChar,
    format: (v) => formatChar(v),
    hint: 'A'
  }
]

/** Clickable bits, most significant first, in byte groups. Clicking a bit toggles it. */
function BitGrid(props: {
  value: bigint
  width: number
  onToggle: (bit: number) => void
}): React.JSX.Element {
  const { value, width, onToggle } = props
  const bytes = Array.from({ length: width / 8 }, (_, b) => width / 8 - 1 - b)
  return (
    <Group gap="md">
      {bytes.map((b) => (
        <Stack key={b} gap={0} align="center">
          <Group gap={2}>
            {Array.from({ length: 8 }, (_, k) => {
              const bit = b * 8 + 7 - k
              const on = ((value >> BigInt(bit)) & 1n) === 1n
              return (
                <Tooltip key={bit} label={`bit ${bit}`} openDelay={400}>
                  <UnstyledButton
                    onClick={() => onToggle(bit)}
                    w={18}
                    ta="center"
                    ff="monospace"
                    fz="sm"
                    bg={on ? 'var(--mantine-color-blue-light)' : undefined}
                    c={on ? 'blue' : 'dimmed'}
                    style={{ borderRadius: 3 }}
                  >
                    {on ? 1 : 0}
                  </UnstyledButton>
                </Tooltip>
              )
            })}
          </Group>
          <Text fz={10} c="dimmed">
            {b * 8 + 7}–{b * 8}
          </Text>
        </Stack>
      ))}
    </Group>
  )
}

export default function NumberBaseConverterPage(): React.JSX.Element {
  // The row being edited keeps the user's raw text; every other row shows the converted value.
  const [active, setActive] = useSaved('NumberBaseConverter.active', { id: '10', text: '255' })
  const [customBase, setCustomBase] = useSaved('NumberBaseConverter.customBase', 3)
  const [widthSel, setWidthSel] = useSaved('NumberBaseConverter.widthSel', 'auto')

  const rows: Row[] = [
    ...FIXED_ROWS,
    {
      ...baseRow(customBase, 'Custom', null),
      id: 'custom',
      label: `Custom · base ${customBase}`
    },
    ...EXTRA_ROWS
  ]

  let value: bigint | undefined
  let error = ''
  try {
    const row = rows.find((r) => r.id === active.id)!
    value = active.text.trim() ? row.parse(active.text) : undefined
  } catch (err) {
    error = (err as Error).message
  }

  // A fixed width applies only if the value fits it, as signed or unsigned.
  const requested = widthSel === 'auto' ? 0 : Number(widthSel)
  const fits =
    value === undefined ||
    !requested ||
    (value >= -(1n << BigInt(requested - 1)) && value < 1n << BigInt(requested))
  const width = fits ? requested : 0

  const bits = value === undefined ? 0 : abs(value).toString(2).length
  const unsigned =
    value !== undefined && width && value < 0n ? value + (1n << BigInt(width)) : value
  const signed =
    unsigned !== undefined && width && unsigned >= 1n << BigInt(width - 1)
      ? unsigned - (1n << BigInt(width))
      : unsigned
  // Bit grid: the chosen width, or the value rounded up to whole bytes.
  const gridWidth =
    width || (value !== undefined && value >= 0n ? Math.max(8, Math.ceil(bits / 8) * 8) : 0)
  const bytes =
    unsigned !== undefined && unsigned >= 0n
      ? (formatBase(unsigned, 16, gridWidth, false).match(/../g) ?? [])
      : []

  const toggle = (bit: number): void => {
    let next = unsigned! ^ (1n << BigInt(bit))
    if (width && value! < 0n && next >= 1n << BigInt(width - 1)) next -= 1n << BigInt(width)
    const row = rows.find((r) => r.id === active.id)!
    const text = row.format(next, width, true)
    setActive(text ? { id: active.id, text } : { id: '10', text: next.toString() })
  }

  return (
    <Stack maw={760}>
      <Text size="sm" c="dimmed">
        Type in any field. Accepts a sign, 0x / 0o / 0b prefixes and _ , or space separators; no
        size limit. With a bit width, negative numbers are shown in two&apos;s complement.
      </Text>
      <Group gap="xs">
        <Text size="sm">{t('Bit width')}</Text>
        <SegmentedControl size="xs" data={WIDTHS} value={widthSel} onChange={setWidthSel} />
      </Group>
      {rows.map((row) => {
        const shown =
          active.id === row.id
            ? active.text
            : value === undefined
              ? ''
              : row.format(value, width, true)
        const copyValue = value === undefined ? '' : row.format(value, width, false)
        return (
          <Group key={row.id} align="end" wrap="nowrap">
            {row.id === 'custom' && (
              <NumberInput
                w={90}
                label={t('Base')}
                min={2}
                max={36}
                clampBehavior="strict"
                allowDecimal={false}
                value={customBase}
                onChange={(v) => typeof v === 'number' && setCustomBase(v)}
              />
            )}
            <TextInput
              style={{ flex: 1 }}
              label={row.label}
              placeholder={value === undefined ? row.hint : '—'}
              value={shown}
              onChange={(e) => setActive({ id: row.id, text: e.currentTarget.value })}
              error={active.id === row.id && !!error}
              styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)' } }}
            />
            <CopyButton value={copyValue}>
              {({ copied, copy }) => (
                <Tooltip label={copied ? 'Copied' : 'Copy without separators'}>
                  <ActionIcon variant="subtle" mb={4} disabled={!copyValue} onClick={copy}>
                    {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
                  </ActionIcon>
                </Tooltip>
              )}
            </CopyButton>
          </Group>
        )
      })}
      {error ? (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      ) : (
        value !== undefined && (
          <Stack gap={6}>
            <Text size="sm" c="dimmed">
              {bits} bit{bits === 1 ? '' : 's'} · {Math.ceil(bits / 8) || 1} byte
              {Math.ceil(bits / 8) > 1 ? 's' : ''}
              {bits > 64 && ' · exceeds 64-bit integer'}
            </Text>
            {!fits && (
              <Text size="sm" c="orange">
                Doesn&apos;t fit in {requested} bits; shown without a fixed width.
              </Text>
            )}
            {width > 0 && (
              <Text size="sm" ff="monospace">
                {width}-bit · unsigned {unsigned!.toString()} · signed {signed!.toString()}
              </Text>
            )}
            {bytes.length > 0 && (
              <Text size="sm" ff="monospace">
                Bytes: big-endian {bytes.join(' ')} · little-endian {[...bytes].reverse().join(' ')}
              </Text>
            )}
            {gridWidth > 0 && gridWidth <= 64 && (
              <BitGrid value={unsigned!} width={gridWidth} onToggle={toggle} />
            )}
          </Stack>
        )
      )}
    </Stack>
  )
}
