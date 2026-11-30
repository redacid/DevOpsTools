import { useSaved } from '../../saved'
import { t } from '../../i18n'
import { useState } from 'react'
import {
  ActionIcon,
  Alert,
  Badge,
  Box,
  Button,
  Card,
  ColorPicker,
  CopyButton,
  Group,
  NumberInput,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip,
  UnstyledButton
} from '@mantine/core'
import { IconCheck, IconColorPicker, IconCopy } from '@tabler/icons-react'
import {
  BLINDNESS,
  cmykToRgb,
  contrastRatio,
  formats,
  harmony,
  HARMONIES,
  hexToRgb,
  parseCssColor,
  rgbToCmyk,
  rgbToHex,
  simulate,
  tonalScale,
  wcagLevel,
  type Blindness,
  type Rgb
} from './color'

const SWATCHES = [
  '#FF0000',
  '#00FF00',
  '#0000FF',
  '#FFFF00',
  '#00FFFF',
  '#FF00FF',
  '#000000',
  '#FFFFFF',
  '#808080',
  '#404040',
  '#C0C0C0',
  '#1976D2',
  '#388E3C',
  '#D32F2F',
  '#F57C00',
  '#7B1FA2',
  '#0097A7',
  '#5D4037',
  '#455A64'
]

const WHITE: Rgb = { r: 255, g: 255, b: 255 }
const BLACK: Rgb = { r: 0, g: 0, b: 0 }

/** Chromium's EyeDropper API: samples any pixel on screen, outside the app window too. */
interface EyeDropperApi {
  open: () => Promise<{ sRGBHex: string }>
}
declare global {
  interface Window {
    EyeDropper?: new () => EyeDropperApi
  }
}

function Swatch({ color, label }: { color: Rgb; label: string }): React.JSX.Element {
  const hex = rgbToHex(color)
  return (
    <Stack gap={4} style={{ flex: 1 }}>
      <Box
        h={90}
        style={{
          background: hex,
          borderRadius: 'var(--mantine-radius-sm)',
          border: '1px solid var(--mantine-color-default-border)'
        }}
      />
      <Text size="xs" c="dimmed">
        {label} · {hex}
      </Text>
    </Stack>
  )
}

function ContrastRow({ bg, fg, name }: { bg: Rgb; fg: Rgb; name: string }): React.JSX.Element {
  const ratio = contrastRatio(bg, fg)
  const level = wcagLevel(ratio)
  return (
    <Group justify="space-between" wrap="nowrap">
      <Box
        px="sm"
        py={4}
        style={{ background: rgbToHex(bg), color: rgbToHex(fg), borderRadius: 4, flex: 1 }}
      >
        {name} text on this colour
      </Box>
      <Text size="sm" ff="monospace" w={60} ta="right">
        {ratio.toFixed(2)}
      </Text>
      <Badge w={80} color={level === 'Fail' ? 'red' : level === 'AA large' ? 'yellow' : 'green'}>
        {level}
      </Badge>
    </Group>
  )
}

/** Row of clickable colour chips; the hex code shows on hover. */
function ChipRow(props: {
  colors: Rgb[]
  current: Rgb
  onPick: (c: Rgb) => void
  height?: number
}): React.JSX.Element {
  const { colors, current, onPick, height = 28 } = props
  const cur = rgbToHex(current)
  return (
    <Group gap={0} wrap="nowrap" style={{ borderRadius: 4, overflow: 'hidden' }}>
      {colors.map((c, i) => {
        const hex = rgbToHex(c)
        return (
          <Tooltip key={i} label={hex}>
            <UnstyledButton
              onClick={() => onPick(c)}
              h={height}
              style={{
                flex: 1,
                background: hex,
                outline: hex === cur ? '2px solid var(--mantine-color-text)' : undefined,
                outlineOffset: -2
              }}
            />
          </Tooltip>
        )
      })}
    </Group>
  )
}

function PaletteCard({ rgb, onPick }: { rgb: Rgb; onPick: (c: Rgb) => void }): React.JSX.Element {
  return (
    <Card withBorder p="sm">
      <Title order={6} mb={6}>
        {t('Palette · click a colour to select it')}
      </Title>
      <Stack gap="xs">
        <Stack gap={2}>
          <Text size="xs" c="dimmed">
            {t('Tints and shades')}
          </Text>
          <ChipRow colors={tonalScale(rgb)} current={rgb} onPick={onPick} />
        </Stack>
        {HARMONIES.map(([name, offsets]) => (
          <Stack gap={2} key={name}>
            <Text size="xs" c="dimmed">
              {name}
            </Text>
            <ChipRow colors={harmony(rgb, offsets)} current={rgb} onPick={onPick} height={22} />
          </Stack>
        ))}
      </Stack>
    </Card>
  )
}

export default function ColorPickerPage(): React.JSX.Element {
  const [rgb, setRgb] = useSaved<Rgb>('ColorPicker.rgb', { r: 25, g: 118, b: 210 })
  const [hexDraft, setHexDraft] = useState<string>()
  const [blindness, setBlindness] = useSaved<Blindness>('ColorPicker.blindness', 'protanopia')
  const [pickError, setPickError] = useState<string>()

  const hex = rgbToHex(rgb)
  const cmyk = rgbToCmyk(rgb)
  const setChannel = (k: keyof Rgb, v: string | number): void => {
    if (typeof v === 'number') setRgb((c) => ({ ...c, [k]: Math.min(255, Math.max(0, v)) }))
  }
  const setCmyk = (i: number, v: string | number): void => {
    if (typeof v !== 'number') return
    const next = [...cmyk] as [number, number, number, number]
    next[i] = Math.min(100, Math.max(0, v))
    setRgb(cmykToRgb(...next))
  }

  const pickFromScreen = async (): Promise<void> => {
    setPickError(undefined)
    if (!window.EyeDropper) return setPickError('Screen eyedropper is not available here')
    try {
      const { sRGBHex } = await new window.EyeDropper().open()
      const c = parseCssColor(sRGBHex)
      if (c) setRgb(c)
      else setPickError(`Unrecognised colour from eyedropper: ${sRGBHex}`)
    } catch (err) {
      // Escape / click-away aborts the picker; that is not an error worth showing.
      if ((err as Error).name !== 'AbortError') setPickError((err as Error).message)
    }
  }

  return (
    <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
      <Stack>
        <ColorPicker
          fullWidth
          format="hex"
          value={hex}
          onChange={(v) => {
            const c = hexToRgb(v)
            if (c) setRgb(c)
          }}
          swatches={SWATCHES}
          swatchesPerRow={10}
        />
        <Group>
          <Button
            leftSection={<IconColorPicker size={16} />}
            variant="light"
            onClick={pickFromScreen}
          >
            {t('Pick from screen')}
          </Button>
          <Text size="xs" c="dimmed">
            {t('Click any pixel on screen; Esc cancels.')}
          </Text>
        </Group>
        {pickError && (
          <Alert color="red" p="xs">
            {pickError}
          </Alert>
        )}

        <Card withBorder p="sm">
          <Stack gap="xs">
            <TextInput
              label="HEX"
              value={hexDraft ?? hex}
              onChange={(e) => {
                const v = e.currentTarget.value
                setHexDraft(v)
                const c = hexToRgb(v)
                if (c) setRgb(c)
              }}
              onBlur={() => setHexDraft(undefined)}
              error={hexDraft !== undefined && !hexToRgb(hexDraft)}
              styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)' } }}
            />
            <SimpleGrid cols={3}>
              {(['r', 'g', 'b'] as const).map((k) => (
                <NumberInput
                  key={k}
                  label={k.toUpperCase()}
                  min={0}
                  max={255}
                  allowDecimal={false}
                  value={rgb[k]}
                  onChange={(v) => setChannel(k, v)}
                />
              ))}
            </SimpleGrid>
            <SimpleGrid cols={4}>
              {['C', 'M', 'Y', 'K'].map((label, i) => (
                <NumberInput
                  key={label}
                  label={`${label} %`}
                  min={0}
                  max={100}
                  allowDecimal={false}
                  value={cmyk[i]}
                  onChange={(v) => setCmyk(i, v)}
                />
              ))}
            </SimpleGrid>
          </Stack>
        </Card>

        <PaletteCard rgb={rgb} onPick={setRgb} />
      </Stack>

      <Stack>
        <Card withBorder p="sm">
          <Title order={6} mb={4}>
            {t('Formats')}
          </Title>
          <Table verticalSpacing={3}>
            <Table.Tbody>
              {formats(rgb).map(([name, value]) => (
                <Table.Tr key={name}>
                  <Table.Td c="dimmed" w={60}>
                    {name}
                  </Table.Td>
                  <Table.Td ff="monospace">{value}</Table.Td>
                  <Table.Td w={40}>
                    <CopyButton value={value}>
                      {({ copied, copy }) => (
                        <Tooltip label={copied ? 'Copied' : 'Copy'}>
                          <ActionIcon variant="subtle" size="sm" onClick={copy}>
                            {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
                          </ActionIcon>
                        </Tooltip>
                      )}
                    </CopyButton>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Card>

        <Card withBorder p="sm">
          <Title order={6} mb={6}>
            {t('Contrast (WCAG 2)')}
          </Title>
          <Stack gap={6}>
            <ContrastRow bg={rgb} fg={WHITE} name="White" />
            <ContrastRow bg={rgb} fg={BLACK} name="Black" />
          </Stack>
        </Card>

        <Card withBorder p="sm">
          <Group justify="space-between" mb={6}>
            <Title order={6}>{t('Colour vision simulation')}</Title>
            <Select
              size="xs"
              w={230}
              data={BLINDNESS.filter((b) => b.value !== 'normal').map((b) => ({ ...b }))}
              value={blindness}
              onChange={(v) => v && setBlindness(v as Blindness)}
              allowDeselect={false}
            />
          </Group>
          <Group gap="sm" wrap="nowrap">
            <Swatch color={rgb} label={t('Normal')} />
            <Swatch
              color={simulate(rgb, blindness)}
              label={BLINDNESS.find((b) => b.value === blindness)!.label.split(' ')[0]}
            />
          </Group>
        </Card>
      </Stack>
    </SimpleGrid>
  )
}
