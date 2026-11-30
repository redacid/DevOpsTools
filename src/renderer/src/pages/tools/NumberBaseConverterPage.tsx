import { useState } from 'react'
import {
  ActionIcon,
  Alert,
  CopyButton,
  Group,
  Stack,
  Text,
  TextInput,
  Tooltip
} from '@mantine/core'
import { IconCheck, IconCopy } from '@tabler/icons-react'

const BASES = [
  { base: 2, label: 'Binary', prefix: /^0b/i },
  { base: 8, label: 'Octal', prefix: /^0o/i },
  { base: 10, label: 'Decimal', prefix: null },
  { base: 16, label: 'Hexadecimal', prefix: /^0x/i },
  // Same digit alphabet as Kotlin/Java Long.toString(32): 0-9A-V (not RFC 4648 Base32).
  { base: 32, label: 'Base 32 (0-9A-V)', prefix: null },
  { base: 36, label: 'Base 36 (0-9A-Z)', prefix: null }
]

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz'

/** Arbitrary-size parse via BigInt; accepts a sign, 0x/0o/0b prefixes, and `_`, `,` or space separators. */
function parse(input: string, base: number, prefix: RegExp | null): bigint {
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

/** Groups digits from the right (4 for binary/hex, 3 for decimal) for readability. */
function format(n: bigint, base: number): string {
  const neg = n < 0n
  const digits = (neg ? -n : n).toString(base).toUpperCase()
  const size = base === 2 || base === 16 ? 4 : base === 10 ? 3 : 0
  const grouped = size
    ? digits.replace(new RegExp(`\\B(?=(.{${size}})+$)`, 'g'), base === 10 ? ',' : ' ')
    : digits
  return (neg ? '-' : '') + grouped
}

export default function NumberBaseConverterPage(): React.JSX.Element {
  // The row being edited keeps the user's raw text; every other row shows the converted value.
  const [active, setActive] = useState({ base: 10, text: '255' })

  let value: bigint | undefined
  let error = ''
  try {
    const def = BASES.find((b) => b.base === active.base)!
    value = active.text.trim() ? parse(active.text, def.base, def.prefix) : undefined
  } catch (err) {
    error = (err as Error).message
  }

  const bits = value === undefined ? 0 : (value < 0n ? -value : value).toString(2).length

  return (
    <Stack maw={760}>
      <Text size="sm" c="dimmed">
        Type in any field. Accepts a sign, 0x / 0o / 0b prefixes and _ , or space separators; no
        size limit.
      </Text>
      {BASES.map(({ base, label }) => {
        const shown =
          active.base === base ? active.text : value === undefined ? '' : format(value, base)
        return (
          <Group key={base} align="end" wrap="nowrap">
            <TextInput
              style={{ flex: 1 }}
              label={`${label} · base ${base}`}
              value={shown}
              onChange={(e) => setActive({ base, text: e.currentTarget.value })}
              error={active.base === base && !!error}
              styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)' } }}
            />
            <CopyButton
              value={
                value === undefined
                  ? ''
                  : (value < 0n ? '-' : '') +
                    (value < 0n ? -value : value).toString(base).toUpperCase()
              }
            >
              {({ copied, copy }) => (
                <Tooltip label={copied ? 'Copied' : 'Copy without separators'}>
                  <ActionIcon variant="subtle" mb={4} disabled={value === undefined} onClick={copy}>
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
          <Text size="sm" c="dimmed">
            {bits} bit{bits === 1 ? '' : 's'} · {Math.ceil(bits / 8) || 1} byte
            {Math.ceil(bits / 8) > 1 ? 's' : ''}
            {bits > 64 && ' · exceeds 64-bit integer'}
          </Text>
        )
      )}
    </Stack>
  )
}
