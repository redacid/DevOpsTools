import { useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  Checkbox,
  CopyButton,
  Group,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Text,
  Textarea
} from '@mantine/core'
import { IconArrowsExchange } from '@tabler/icons-react'

type Mode = 'encode' | 'decode'

const MONO = { input: { fontFamily: 'var(--mantine-font-family-monospace)' } }

function encode(text: string, urlSafe: boolean): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  // Chunked: String.fromCharCode(...bytes) overflows the call stack on large input.
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  const b64 = btoa(bin)
  return urlSafe ? b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b64
}

/** Accepts standard and URL-safe alphabets, missing padding and embedded whitespace. */
function decode(input: string): string {
  let s = input.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')
  if (/[^A-Za-z0-9+/=]/.test(s)) throw new Error('Input contains characters outside Base64')
  s = s.replace(/=+$/, '')
  if (s.length % 4 === 1) throw new Error('Invalid Base64 length')
  s += '='.repeat((4 - (s.length % 4)) % 4)
  const bytes = Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new Error(`Decoded ${bytes.length} bytes are binary, not UTF-8 text`)
  }
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const BYTE_COLORS = ['blue', 'grape', 'teal']
const CELL = 13

/** Printable form of a byte for the diagram. */
const byteLabel = (b: number): string => (b >= 0x21 && b < 0x7f ? String.fromCharCode(b) : '·')

/** One 3-byte group: bytes on top, their 24 bits, and the four 6-bit Base64 characters below. */
function Group24({ bytes, urlSafe }: { bytes: number[]; urlSafe: boolean }): React.JSX.Element {
  const bits = bytes.flatMap((b) => Array.from({ length: 8 }, (_, i) => (b >> (7 - i)) & 1))
  const sextets = Math.ceil(bits.length / 6)
  const alpha = urlSafe ? ALPHABET.replace('+', '-').replace('/', '_') : ALPHABET
  const grid = { display: 'grid', gridTemplateColumns: `repeat(24, ${CELL}px)`, gap: 1 }
  return (
    <Stack gap={3}>
      <Box style={grid}>
        {[0, 1, 2].map((i) => (
          <Box
            key={i}
            ta="center"
            fz="xs"
            ff="monospace"
            style={{
              gridColumn: `span 8`,
              borderRadius: 3,
              background:
                i < bytes.length ? `var(--mantine-color-${BYTE_COLORS[i]}-light)` : undefined,
              border:
                i < bytes.length ? undefined : '1px dashed var(--mantine-color-default-border)'
            }}
          >
            {i < bytes.length
              ? `${byteLabel(bytes[i])} ${bytes[i].toString(16).padStart(2, '0').toUpperCase()}`
              : '—'}
          </Box>
        ))}
      </Box>
      <Box style={grid}>
        {Array.from({ length: 24 }, (_, i) => (
          <Box
            key={i}
            ta="center"
            fz={10}
            ff="monospace"
            c={i < bits.length ? 'white' : 'dimmed'}
            style={{
              borderRadius: 2,
              background:
                i < bits.length
                  ? `var(--mantine-color-${BYTE_COLORS[Math.floor(i / 8)]}-filled)`
                  : 'var(--mantine-color-default-border)'
            }}
          >
            {i < bits.length ? bits[i] : 0}
          </Box>
        ))}
      </Box>
      <Box style={grid}>
        {[0, 1, 2, 3].map((k) => {
          const pad = k >= sextets
          const v =
            bits.slice(k * 6, k * 6 + 6).reduce((a, b) => a * 2 + b, 0) <<
            (6 - Math.min(6, Math.max(0, bits.length - k * 6)))
          return (
            <Box
              key={k}
              ta="center"
              style={{
                gridColumn: 'span 6',
                borderRadius: 3,
                border: '1px solid var(--mantine-color-default-border)'
              }}
            >
              <Text ff="monospace" fw={700} size="md" c={pad ? 'dimmed' : undefined}>
                {pad ? (urlSafe ? '∅' : '=') : alpha[v]}
              </Text>
              <Text fz={10} c="dimmed">
                {pad ? 'padding' : v}
              </Text>
            </Box>
          )
        })}
      </Box>
    </Stack>
  )
}

/** How the first bytes of the text become Base64, plus the size overhead. */
function Breakdown({ text, urlSafe }: { text: string; urlSafe: boolean }): React.JSX.Element {
  const bytes = [...new TextEncoder().encode(text)]
  const chars = urlSafe ? Math.ceil((bytes.length * 4) / 3) : Math.ceil(bytes.length / 3) * 4
  const groups = [bytes.slice(0, 3), bytes.slice(3, 6)].filter((g) => g.length)
  return (
    <Card withBorder p="sm">
      <Group justify="space-between" mb="xs">
        <Text size="sm" fw={500}>
          How it&apos;s encoded{bytes.length > 6 ? ' · first 6 bytes' : ''}
        </Text>
        <Text size="sm" c="dimmed">
          {bytes.length.toLocaleString('en-US')} bytes → {chars.toLocaleString('en-US')} chars
          {bytes.length > 0 && ` (+${Math.round((chars / bytes.length - 1) * 100)}%)`}
        </Text>
      </Group>
      <Group gap="xl" align="start">
        {groups.map((g, i) => (
          <Group24 key={i} bytes={g} urlSafe={urlSafe} />
        ))}
      </Group>
      <Text size="xs" c="dimmed" mt="xs">
        Every 3 bytes (24 bits) are split into four 6-bit numbers, each picked from a 64-character
        alphabet. A short last group is padded with =.
      </Text>
    </Card>
  )
}

export default function Base64Page(): React.JSX.Element {
  const [mode, setMode] = useState<Mode>('encode')
  const [input, setInput] = useState('')
  const [urlSafe, setUrlSafe] = useState(false)

  let output = ''
  let error = ''
  if (input) {
    try {
      output = mode === 'encode' ? encode(input, urlSafe) : decode(input)
    } catch (err) {
      error = (err as Error).message
    }
  }

  // Feed the result back as input with the opposite operation.
  const swap = (): void => {
    setInput(output)
    setMode(mode === 'encode' ? 'decode' : 'encode')
  }

  return (
    <Stack>
      <Group>
        <SegmentedControl
          data={[
            { value: 'encode', label: 'Encode' },
            { value: 'decode', label: 'Decode' }
          ]}
          value={mode}
          onChange={(v) => setMode(v as Mode)}
        />
        <Checkbox
          label="URL-safe (no padding)"
          disabled={mode === 'decode'}
          checked={urlSafe}
          onChange={(e) => setUrlSafe(e.currentTarget.checked)}
        />
      </Group>
      <SimpleGrid cols={{ base: 1, md: 2 }}>
        <Textarea
          label={mode === 'encode' ? 'Text' : 'Base64'}
          autosize
          minRows={12}
          maxRows={30}
          styles={MONO}
          value={input}
          onChange={(e) => setInput(e.currentTarget.value)}
        />
        <Textarea
          label={mode === 'encode' ? 'Base64' : 'Text'}
          autosize
          minRows={12}
          maxRows={30}
          styles={MONO}
          readOnly
          value={output}
          error={error || undefined}
        />
      </SimpleGrid>
      {error && (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      )}
      {!error && input && (
        <Breakdown
          text={mode === 'encode' ? input : output}
          urlSafe={mode === 'encode' && urlSafe}
        />
      )}
      <Group>
        <CopyButton value={output}>
          {({ copied, copy }) => (
            <Button variant="light" disabled={!output} onClick={copy}>
              {copied ? 'Copied' : 'Copy result'}
            </Button>
          )}
        </CopyButton>
        <Button
          variant="default"
          leftSection={<IconArrowsExchange size={16} />}
          disabled={!output}
          onClick={swap}
        >
          Use result as input
        </Button>
        <Button variant="subtle" color="gray" disabled={!input} onClick={() => setInput('')}>
          Clear
        </Button>
      </Group>
    </Stack>
  )
}
