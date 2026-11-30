import { useSaved } from '../../saved'
import { t } from '../../i18n'
import { useMemo, useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Group,
  PasswordInput,
  SegmentedControl,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput
} from '@mantine/core'
import { IconDownload } from '@tabler/icons-react'
import qrcode from 'qrcode-generator'

type Level = 'L' | 'M' | 'Q' | 'H'

/** Wi-Fi join code understood by phone cameras; ; , : \ and " are escaped. */
function wifiPayload(ssid: string, password: string, security: string, hidden: boolean): string {
  const esc = (s: string): string => s.replace(/([\\;,:"])/g, '\\$1')
  return `WIFI:T:${security};S:${esc(ssid)};${security === 'nopass' ? '' : `P:${esc(password)};`}${hidden ? 'H:true;' : ''};`
}

/** Module matrix for the text, UTF-8 encoded. */
function matrix(text: string, level: Level): boolean[][] {
  // The library's default keeps only the low byte of each char; QR readers expect UTF-8.
  qrcode.stringToBytes = (s: string): number[] => [...new TextEncoder().encode(s)]
  const q = qrcode(0, level)
  q.addData(text, 'Byte')
  q.make()
  const n = q.getModuleCount()
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => q.isDark(r, c)))
}

function pngDataUrl(m: boolean[][], scale = 10, margin = 4): string {
  const n = m.length + margin * 2
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = n * scale
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#000'
  m.forEach((row, r) =>
    row.forEach(
      (dark, c) => dark && ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale)
    )
  )
  return canvas.toDataURL('image/png')
}

export default function QrPage(): React.JSX.Element {
  const [mode, setMode] = useSaved<'text' | 'wifi'>('Qr.mode', 'text')
  const [text, setText] = useState('https://github.com/redacid/DevOpsTools')
  const [ssid, setSsid] = useState('')
  const [pass, setPass] = useState('')
  const [security, setSecurity] = useSaved<string | null>('Qr.security', 'WPA')
  const [hidden, setHidden] = useSaved('Qr.hidden', false)
  const [level, setLevel] = useSaved<Level>('Qr.level', 'M')

  const payload = mode === 'wifi' ? wifiPayload(ssid, pass, security ?? 'WPA', hidden) : text
  const { m, error } = useMemo(() => {
    if (!payload || (mode === 'wifi' && !ssid)) return { m: undefined, error: '' }
    try {
      return { m: matrix(payload, level), error: '' }
    } catch (err) {
      return { m: undefined, error: String((err as Error).message ?? err) }
    }
  }, [payload, level, mode, ssid])

  const n = m ? m.length + 8 : 0
  return (
    <Group align="start" maw={1000} wrap="wrap">
      <Stack style={{ flex: 1 }} miw={320}>
        <SegmentedControl
          w={240}
          value={mode}
          onChange={(v) => setMode(v as 'text' | 'wifi')}
          data={[
            { value: 'text', label: t('Text / URL') },
            { value: 'wifi', label: 'Wi-Fi' }
          ]}
        />
        {mode === 'text' ? (
          <Textarea
            label={t('Content')}
            autosize
            minRows={4}
            maxRows={12}
            value={text}
            onChange={(e) => setText(e.currentTarget.value)}
          />
        ) : (
          <>
            <TextInput
              label={t('Network name (SSID)')}
              value={ssid}
              onChange={(e) => setSsid(e.currentTarget.value)}
            />
            <Select
              label={t('Security')}
              data={[
                { value: 'WPA', label: 'WPA/WPA2/WPA3' },
                { value: 'WEP', label: 'WEP' },
                { value: 'nopass', label: t('None') }
              ]}
              value={security}
              onChange={setSecurity}
              allowDeselect={false}
            />
            {security !== 'nopass' && (
              <PasswordInput
                label={t('Password')}
                value={pass}
                onChange={(e) => setPass(e.currentTarget.value)}
              />
            )}
            <Checkbox
              label={t('Hidden network')}
              checked={hidden}
              onChange={(e) => setHidden(e.currentTarget.checked)}
            />
          </>
        )}
        <Group gap="xs">
          <Text size="sm">{t('Error correction')}</Text>
          <SegmentedControl
            size="xs"
            value={level}
            onChange={(v) => setLevel(v as Level)}
            data={['L', 'M', 'Q', 'H']}
          />
        </Group>
        <Text size="xs" c="dimmed">
          Higher levels survive more damage or a logo on top, at the cost of a denser code.
          Generated locally.
        </Text>
        {error && (
          <Alert color="red" p="xs">
            {error.includes('overflow') ? 'Too much data for a QR code' : error}
          </Alert>
        )}
      </Stack>
      {m && (
        <Card withBorder p="md" w={340}>
          <svg
            viewBox={`0 0 ${n} ${n}`}
            width="100%"
            shapeRendering="crispEdges"
            style={{ background: '#fff', borderRadius: 4 }}
          >
            {m.flatMap((row, r) =>
              row.map((dark, c) =>
                dark ? (
                  <rect key={`${r}-${c}`} x={c + 4} y={r + 4} width={1} height={1} fill="#000" />
                ) : null
              )
            )}
          </svg>
          <Group justify="space-between" mt="sm">
            <Text size="xs" c="dimmed">
              {m.length}×{m.length} modules
            </Text>
            <Button
              size="xs"
              variant="light"
              leftSection={<IconDownload size={14} />}
              component="a"
              href={pngDataUrl(m)}
              download={mode === 'wifi' ? `wifi-${ssid || 'network'}.png` : 'qrcode.png'}
            >
              PNG
            </Button>
          </Group>
        </Card>
      )}
    </Group>
  )
}
