import { useEffect, useState } from 'react'
import { t } from '../../i18n'
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  CopyButton,
  Group,
  Paper,
  SegmentedControl,
  Stack,
  Table,
  Text,
  Textarea,
  TextInput,
  Tooltip
} from '@mantine/core'
import { IconCheck, IconCopy, IconFile, IconUpload } from '@tabler/icons-react'
import { ipcError } from '../../ipcError'

const ALGS = ['md5', 'sha1', 'sha256', 'sha384', 'sha512']
const LABEL: Record<string, string> = {
  md5: 'MD5',
  sha1: 'SHA-1',
  sha256: 'SHA-256',
  sha384: 'SHA-384',
  sha512: 'SHA-512'
}
const WEAK = ['md5', 'sha1']

const fmtSize = (n: number): string =>
  n < 1024
    ? `${n} B`
    : n < 1048576
      ? `${(n / 1024).toFixed(1)} KiB`
      : n < 1073741824
        ? `${(n / 1048576).toFixed(1)} MiB`
        : `${(n / 1073741824).toFixed(2)} GiB`

/** Expected checksum as pasted: a bare hex digest or a "<hex>  file" line from *sum tools. */
const expectedHex = (s: string): string => s.trim().split(/\s+/)[0]?.toLowerCase() ?? ''

export default function HashPage(): React.JSX.Element {
  const [mode, setMode] = useState<'text' | 'file'>('text')
  const [text, setText] = useState('hello')
  const [hmacKey, setHmacKey] = useState('')
  const [file, setFile] = useState<{ path: string; size?: number }>()
  const [digests, setDigests] = useState<Record<string, string>>()
  const [expected, setExpected] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [dragging, setDragging] = useState(false)

  // Text hashes follow the input as you type.
  useEffect(() => {
    if (mode !== 'text') return
    let stale = false
    window.api.hash
      .text(text, hmacKey || undefined)
      .then((d) => !stale && setDigests(d))
      .catch((err) => !stale && setError(ipcError(err)))
    return () => {
      stale = true
    }
  }, [mode, text, hmacKey])

  const hashPath = async (path: string): Promise<void> => {
    setMode('file')
    setFile({ path })
    setDigests(undefined)
    setError(undefined)
    setBusy(true)
    try {
      const r = await window.api.hash.file(path)
      setFile({ path, size: r.size })
      setDigests(r.digests)
    } catch (err) {
      setError(ipcError(err))
    } finally {
      setBusy(false)
    }
  }

  const want = expectedHex(expected)
  const matched = want && digests ? ALGS.find((a) => digests[a] === want) : undefined

  return (
    <Stack
      maw={1000}
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        const f = e.dataTransfer.files[0]
        if (f) hashPath(window.api.files.pathFor(f))
      }}
    >
      <SegmentedControl
        w={260}
        value={mode}
        onChange={(v) => {
          setMode(v as 'text' | 'file')
          setDigests(undefined)
          setError(undefined)
        }}
        data={[
          { value: 'text', label: t('Text') },
          { value: 'file', label: t('File') }
        ]}
      />

      {mode === 'text' ? (
        <>
          <Textarea
            label={t('Text (UTF-8)')}
            autosize
            minRows={3}
            maxRows={12}
            styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)' } }}
            value={text}
            onChange={(e) => setText(e.currentTarget.value)}
          />
          <TextInput
            label={t('HMAC key')}
            description={t('Leave empty for plain hashes')}
            w={420}
            value={hmacKey}
            onChange={(e) => setHmacKey(e.currentTarget.value)}
          />
        </>
      ) : (
        <Paper
          withBorder
          p="xl"
          radius="md"
          style={{
            borderStyle: 'dashed',
            borderColor: dragging ? 'var(--mantine-color-blue-filled)' : undefined,
            background: dragging ? 'var(--mantine-color-blue-light)' : undefined
          }}
        >
          <Stack align="center" gap="xs">
            <IconUpload size={32} stroke={1.4} />
            <Text>{t('Drop a file here')}</Text>
            <Button
              variant="light"
              leftSection={<IconFile size={16} />}
              loading={busy}
              onClick={async () => {
                const p = await window.api.files.open()
                if (p) hashPath(p)
              }}
            >
              {t('Choose file')}
            </Button>
            {file && (
              <Text size="sm" ff="monospace" ta="center" style={{ wordBreak: 'break-all' }}>
                {file.path}
                {file.size !== undefined && (
                  <Text span c="dimmed" inherit>
                    {' '}
                    · {fmtSize(file.size)}
                  </Text>
                )}
              </Text>
            )}
          </Stack>
        </Paper>
      )}

      <TextInput
        label={t('Expected checksum')}
        description={t('Paste a digest or a line from sha256sum / md5sum to compare')}
        styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)' } }}
        value={expected}
        onChange={(e) => setExpected(e.currentTarget.value)}
        rightSection={
          want && digests ? (
            matched ? (
              <IconCheck size={18} color="var(--mantine-color-green-filled)" />
            ) : undefined
          ) : undefined
        }
      />
      {want && digests && (
        <Alert color={matched ? 'green' : 'red'} p="xs">
          {matched ? `Matches ${LABEL[matched]}` : 'Does not match any of the digests below'}
        </Alert>
      )}

      {error && (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      )}

      {digests && (
        <Card withBorder p={0}>
          <Table verticalSpacing={6}>
            <Table.Tbody>
              {ALGS.map((a) => (
                <Table.Tr
                  key={a}
                  bg={matched === a ? 'var(--mantine-color-green-light)' : undefined}
                >
                  <Table.Td w={130}>
                    <Group gap={6}>
                      <Text size="sm" fw={600}>
                        {hmacKey && mode === 'text' ? `HMAC-${LABEL[a]}` : LABEL[a]}
                      </Text>
                      {WEAK.includes(a) && (
                        <Tooltip label={t('Fine for checksums, broken for security')}>
                          <Badge size="xs" color="gray" variant="light">
                            {t('weak')}
                          </Badge>
                        </Tooltip>
                      )}
                    </Group>
                  </Table.Td>
                  <Table.Td
                    ff="monospace"
                    fz="sm"
                    style={{ wordBreak: 'break-all', userSelect: 'text' }}
                  >
                    {digests[a]}
                  </Table.Td>
                  <Table.Td w={40}>
                    <CopyButton value={digests[a]}>
                      {({ copied, copy }) => (
                        <ActionIcon variant="subtle" size="sm" onClick={copy}>
                          {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
                        </ActionIcon>
                      )}
                    </CopyButton>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Card>
      )}
    </Stack>
  )
}
