import { useState } from 'react'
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

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz'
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

const abs = (n: bigint): bigint => (n < 0n ? -n : n)

/** Arbitrary-size parse via BigInt; accepts a sign, 0x/0o/0b prefixes, and `_`, `,` or space separators. */
function parseBase(input: string, base: number, prefix: RegExp | null): bigint {
  let s = input
    .trim()
    .toLowerCase()
    .replace(/[_,\s]/g, '')
  const negative = s.startsWith('-')
  if (negative || s.startsWith('+')) s = s.slice(1)
  if (prefix) s = s.replace(prefix, '')
  if (!s) throw new Error('Enter a number')
  let n = 0n
  for (const c of s) {
    const d = DIGITS.indexOf(c)
    if (d < 0 || d >= base) {
      throw new Error(
        `"${c}" is not a base ${base} digit (allowed: ${DIGITS.slice(0, base).toUpperCase()})`
      )
    }
    n = n * BigInt(base) + BigInt(d)
  }
  return negative ? -n : n
}

/**
 * With a fixed width, negative values are shown as two's complement and power-of-two bases are
 * zero-padded to the width. Digits are grouped from the right (4 for binary/hex, 3 for decimal).
 */
function formatBase(n: bigint, base: number, width: number, pretty: boolean): string {
  let v = n
  let pad = 0
  if (width) {
    if (v < 0n) v += 1n << BigInt(width)
    const bitsPerDigit = Math.log2(base)
    if (Number.isInteger(bitsPerDigit)) pad = Math.ceil(width / bitsPerDigit)
  }
  const neg = v < 0n
  const digits = abs(v).toString(base).toUpperCase().padStart(pad, '0')
  const size = !pretty ? 0 : base === 2 || base === 16 ? 4 : base === 10 ? 3 : 0
  const grouped = size
    ? digits.replace(new RegExp(`\\B(?=(.{${size}})+$)`, 'g'), base === 10 ? ',' : ' ')
    : digits
  return (neg ? '-' : '') + grouped
}

function baseRow(base: number, label: string, prefix: RegExp | null, hint?: string): Row {
  return {
    id: String(base),
    label: `${label} · base ${base}`,
    parse: (t) => parseBase(t, base, prefix),
    // Decimal always shows the plain signed value.
    format: (v, w, pretty) => formatBase(v, base, base === 10 ? 0 : w, pretty),
    hint
  }
}

// Unix mode bits: [mask, char] for each of the 9 rwx positions; special bits replace x.
const PERM = [0o400, 0o200, 0o100, 0o40, 0o20, 0o10, 0o4, 0o2, 0o1]
const SPECIAL: Record<number, [number, string]> = {
  2: [0o4000, 's'],
  5: [0o2000, 's'],
  8: [0o1000, 't']
}

function formatPerms(v: bigint): string {
  if (v < 0n || v > 0o7777n) return ''
  const n = Number(v)
  return PERM.map((mask, i) => {
    const set = (n & mask) !== 0
    const special = SPECIAL[i]
    if (special && n & special[0]) return set ? special[1] : special[1].toUpperCase()
    return set ? 'rwx'[i % 3] : '-'
  }).join('')
}

function parsePerms(text: string): bigint {
  // Allow a leading file type char as printed by `ls -l` (e.g. -rwxr-xr-x, drwxr-xr-x).
  const s = text.trim().replace(/^[-dlcbps](?=.{9}$)/, '')
  if (!/^[r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-]$/.test(s)) {
    throw new Error('Permissions look like rwxr-xr-x (s/S for setuid/setgid, t/T for sticky)')
  }
  let n = 0
  ;[...s].forEach((c, i) => {
    const special = SPECIAL[i]
    if (special && (c === special[1] || c === special[1].toUpperCase())) n |= special[0]
    if (c !== '-' && c !== 'S' && c !== 'T') n |= PERM[i]
  })
  return BigInt(n)
}

function formatChar(v: bigint): string {
  if (v < 0x20n || v > 0x10ffffn || (v >= 0x7fn && v < 0xa0n) || (v >= 0xd800n && v <= 0xdfffn))
    return ''
  return String.fromCodePoint(Number(v))
}

function parseChar(text: string): bigint {
  const chars = [...text]
  if (chars.length !== 1) throw new Error('Enter a single character')
  return BigInt(chars[0].codePointAt(0)!)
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
    label: 'Unix permissions (octal 0–7777)',
    parse: parsePerms,
    format: (v) => formatPerms(v),
    hint: 'rwxr-xr-x'
  },
  {
    id: 'char',
    label: 'Unicode character (code point)',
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
  const [active, setActive] = useState({ id: '10', text: '255' })
  const [customBase, setCustomBase] = useState(3)
  const [widthSel, setWidthSel] = useState('auto')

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
        <Text size="sm">Bit width</Text>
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
                label="Base"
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
