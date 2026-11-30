import { useState } from 'react'
import {
  Alert,
  Button,
  Checkbox,
  CopyButton,
  Group,
  SegmentedControl,
  SimpleGrid,
  Stack,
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
