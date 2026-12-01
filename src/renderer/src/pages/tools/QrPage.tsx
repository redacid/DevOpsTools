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
import { IconCheck, IconCopy, IconDownload } from '@tabler/icons-react'
import logoUrl from '../../assets/logo.png'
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

/** Centred square of modules cleared for the logo: [first module, side]; both odd, so it centres. */
function logoArea(size: number): [number, number] {
  const side = Math.max(5, Math.round(size * 0.22) | 1)
  return [(size - side) / 2, side]
}

const inLogo = (r: number, c: number, [at, side]: [number, number]): boolean =>
  r >= at && r < at + side && c >= at && c < at + side

const loadLogo = (): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = logoUrl
  })

async function pngBlob(m: boolean[][], logo: boolean, scale = 10, margin = 4): Promise<Blob> {
  const n = m.length + margin * 2
  const area = logoArea(m.length)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = n * scale
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#000'
  m.forEach((row, r) =>
    row.forEach(
      (dark, c) =>
        dark &&
        !(logo && inLogo(r, c, area)) &&
        ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale)
    )
  )
  if (logo) {
    const [at, side] = area
    ctx.drawImage(
      await loadLogo(),
      (at + margin) * scale,
      (at + margin) * scale,
      side * scale,
      side * scale
    )
  }
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed'))), 'image/png')
  )
}

export default function QrPage(): React.JSX.Element {
  const [mode, setMode] = useSaved<'text' | 'wifi'>('Qr.mode', 'text')
  const [text, setText] = useState('https://github.com/redacid/DevOpsTools')
  const [ssid, setSsid] = useState('')
  const [pass, setPass] = useState('')
  const [security, setSecurity] = useSaved<string | null>('Qr.security', 'WPA')
  const [hidden, setHidden] = useSaved('Qr.hidden', false)
  const [level, setLevel] = useSaved<Level>('Qr.level', 'M')
  const [logo, setLogo] = useSaved('Qr.logo', false)
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState('')
  // The logo hides about 5% of the modules; only H (30% recovery) leaves a safe margin.
  const effective: Level = logo ? 'H' : level

  const payload = mode === 'wifi' ? wifiPayload(ssid, pass, security ?? 'WPA', hidden) : text
  const { m, error } = useMemo(() => {
    if (!payload || (mode === 'wifi' && !ssid)) return { m: undefined, error: '' }
    try {
      return { m: matrix(payload, effective), error: '' }
    } catch (err) {
      return { m: undefined, error: String((err as Error).message ?? err) }
    }
  }, [payload, effective, mode, ssid])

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
            value={effective}
            onChange={(v) => setLevel(v as Level)}
            data={['L', 'M', 'Q', 'H']}
            disabled={logo}
          />
        </Group>
        <Checkbox
          label={t('Logo in the centre')}
          description={t('Uses error correction H so the code still scans')}
          checked={logo}
          onChange={(e) => setLogo(e.currentTarget.checked)}
        />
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
                dark && !(logo && inLogo(r, c, logoArea(m.length))) ? (
                  <rect key={`${r}-${c}`} x={c + 4} y={r + 4} width={1} height={1} fill="#000" />
                ) : null
              )
            )}
            {logo && (
              <image
                href={logoUrl}
                x={logoArea(m.length)[0] + 4}
                y={logoArea(m.length)[0] + 4}
                width={logoArea(m.length)[1]}
                height={logoArea(m.length)[1]}
              />
            )}
          </svg>
          <Group justify="space-between" mt="sm">
            <Text size="xs" c="dimmed">
              {m.length}×{m.length} modules
            </Text>
            <Group gap="xs">
              <Button
                size="xs"
                variant="light"
                color={copied ? 'teal' : undefined}
                leftSection={copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
                onClick={async () => {
                  setCopyError('')
                  try {
                    const blob = await pngBlob(m, logo)
                    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
                    setCopied(true)
                    setTimeout(() => setCopied(false), 1500)
                  } catch (err) {
                    setCopyError(String((err as Error).message ?? err))
                  }
                }}
              >
                {copied ? t('Copied') : t('Copy image')}
              </Button>
              <Button
                size="xs"
                variant="light"
                leftSection={<IconDownload size={14} />}
                onClick={async () => {
                  const url = URL.createObjectURL(await pngBlob(m, logo))
                  const a = document.createElement('a')
                  a.href = url
                  a.download = mode === 'wifi' ? `wifi-${ssid || 'network'}.png` : 'qrcode.png'
                  a.click()
                  setTimeout(() => URL.revokeObjectURL(url), 1000)
                }}
              >
                PNG
              </Button>
            </Group>
          </Group>
          {copyError && (
            <Alert color="red" p="xs" mt="xs">
              {copyError}
            </Alert>
          )}
        </Card>
      )}
    </Group>
  )
}
