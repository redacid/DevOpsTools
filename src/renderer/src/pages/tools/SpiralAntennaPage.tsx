import { useSaved } from '../../saved'
import { t } from '../../i18n'
import {
  Alert,
  Card,
  List,
  NumberInput,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Title
} from '@mantine/core'
import AntennaView from './AntennaView'
import { calculateAntenna, FRACTIONS, FREQUENCY_PRESETS, type AntennaInput } from './antenna'

type Row = [string, string]

function Section({ title, rows }: { title: string; rows: Row[] }): React.JSX.Element {
  return (
    <Card withBorder p="sm">
      <Title order={6} mb={4}>
        {title}
      </Title>
      <Table verticalSpacing={3} fz="sm">
        <Table.Tbody>
          {rows.map(([k, v]) => (
            <Table.Tr key={k}>
              <Table.Td c="dimmed" w="55%">
                {k}
              </Table.Td>
              <Table.Td ff="monospace">{v}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Card>
  )
}

export default function SpiralAntennaPage(): React.JSX.Element {
  const [input, setInput] = useSaved<AntennaInput>('SpiralAntenna.input', {
    frequencyMHz: 433.92,
    wireDiameterMm: 0.75,
    powerW: 0.01,
    fraction: 1 / 4,
    mode: 'diameter',
    coilDiameterMm: 5,
    turns: 10,
    pitchMm: 3
  })
  const set = (patch: Partial<AntennaInput>): void => setInput((s) => ({ ...s, ...patch }))
  const num = (v: string | number): number => (typeof v === 'number' ? v : Number.NaN)

  let error = ''
  let r: ReturnType<typeof calculateAntenna> | undefined
  try {
    r = calculateAntenna(input)
  } catch (err) {
    error = (err as Error).message
  }

  const preset = FREQUENCY_PRESETS.find((p) => p.mhz === input.frequencyMHz)

  return (
    <Stack>
      <SimpleGrid cols={{ base: 2, md: 4 }}>
        <Select
          label={t('Band preset')}
          placeholder={t('Custom')}
          data={FREQUENCY_PRESETS.map((p) => p.label)}
          value={preset?.label ?? null}
          onChange={(v) => {
            const p = FREQUENCY_PRESETS.find((x) => x.label === v)
            if (p) set({ frequencyMHz: p.mhz })
          }}
        />
        <NumberInput
          label={t('Frequency, MHz')}
          decimalScale={3}
          min={0}
          value={input.frequencyMHz}
          onChange={(v) => set({ frequencyMHz: num(v) })}
        />
        <Select
          label={t('Electrical length')}
          data={FRACTIONS.map(({ value, label }) => ({ value, label }))}
          value={FRACTIONS.find((f) => f.factor === input.fraction)?.value}
          onChange={(v) => {
            const f = FRACTIONS.find((x) => x.value === v)
            if (f) set({ fraction: f.factor })
          }}
          allowDeselect={false}
        />
        <NumberInput
          label={t('TX power, W')}
          decimalScale={4}
          min={0}
          value={input.powerW}
          onChange={(v) => set({ powerW: num(v) })}
        />
        <NumberInput
          label={t('Wire diameter, mm')}
          decimalScale={3}
          step={0.05}
          min={0}
          value={input.wireDiameterMm}
          onChange={(v) => set({ wireDiameterMm: num(v) })}
        />
        <NumberInput
          label={t('Pitch (centre to centre), mm')}
          decimalScale={3}
          step={0.1}
          min={0}
          value={input.pitchMm}
          onChange={(v) => set({ pitchMm: num(v) })}
        />
        <Stack gap={4}>
          <Text size="sm" fw={500}>
            {t('Solve for')}
          </Text>
          <SegmentedControl
            data={[
              { value: 'diameter', label: t('Turns') },
              { value: 'turns', label: t('Diameter') }
            ]}
            value={input.mode}
            onChange={(v) => set({ mode: v as AntennaInput['mode'] })}
          />
        </Stack>
        {input.mode === 'diameter' ? (
          <NumberInput
            label={t('Coil (former) diameter, mm')}
            decimalScale={2}
            min={0}
            value={input.coilDiameterMm}
            onChange={(v) => set({ coilDiameterMm: num(v) })}
          />
        ) : (
          <NumberInput
            label={t('Number of turns')}
            allowDecimal={false}
            min={1}
            value={input.turns}
            onChange={(v) => set({ turns: num(v) })}
          />
        )}
      </SimpleGrid>

      {error && (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      )}

      {r && (
        <>
          <SimpleGrid cols={{ base: 1, md: 2 }}>
            <Card withBorder p="sm">
              <Title order={6} mb={4}>
                {t('Model (to scale)')}
              </Title>
              <div style={{ height: 260 }}>
                <AntennaView
                  coilDiameterMm={r.coilDiameterMm}
                  wireDiameterMm={input.wireDiameterMm}
                  pitchMm={input.pitchMm}
                  turns={r.turns}
                />
              </div>
            </Card>
            <Section
              title={t('Geometry')}
              rows={[
                ['Wavelength', `${r.wavelengthMm.toFixed(0)} mm`],
                ['Target wire length', `${r.targetLengthMm.toFixed(0)} mm`],
                ['Actual wire length', `${r.actualLengthMm.toFixed(0)} mm`],
                ['Turns', String(r.turns)],
                ['Coil diameter', `${r.coilDiameterMm.toFixed(2)} mm`],
                ['Coil height', `${r.coilHeightMm.toFixed(2)} mm`],
                ['Inductance (Wheeler)', `${r.inductanceUH.toFixed(4)} µH`]
              ]}
            />
            <Section
              title={t('Wire')}
              rows={[
                ['Skin depth', `${r.skinDepthMm.toFixed(4)} mm`],
                ['Cross-section in use', `${(r.skinUsage * 100).toFixed(1)}%`],
                ['Loss resistance', `${r.wireResistance.toFixed(4)} Ω`],
                ['Radiation resistance', `${r.radiationResistance.toFixed(4)} Ω`],
                ['Q factor', r.q.toFixed(1)],
                ['Current distribution', r.wireQuality]
              ]}
            />
            <Section
              title={t('Performance (estimate)')}
              rows={[
                ['Efficiency', `${(r.efficiency * 100).toFixed(1)}%`],
                ['Gain', `${r.gainDbi.toFixed(2)} dBi`],
                ['EIRP', `${r.eirpW.toFixed(4)} W`],
                ['Input impedance', `${r.impedance.toFixed(0)} Ω`],
                ['Bandwidth', `${r.bandwidthMHz.toFixed(2)} MHz`],
                ['Range', `≈ ${r.rangeM.toFixed(0)} m`]
              ]}
            />
          </SimpleGrid>
          <Card withBorder p="sm">
            <Title order={6} mb={4}>
              {t('Recommendations')}
            </Title>
            <List size="sm" spacing={2}>
              {r.recommendations.map((t) => (
                <List.Item key={t}>{t}</List.Item>
              ))}
            </List>
            <Text size="xs" c="dimmed" mt="xs">
              Gain, impedance, efficiency limits and range are empirical rules of thumb carried over
              from the original app, not an electromagnetic simulation — verify with a VNA.
            </Text>
          </Card>
        </>
      )}
    </Stack>
  )
}
