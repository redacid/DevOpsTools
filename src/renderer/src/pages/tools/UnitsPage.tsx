import { useSaved } from '../../saved'
import { t } from '../../i18n'
import {
  Card,
  Group,
  NumberInput,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Title
} from '@mantine/core'
import {
  duration,
  fmt,
  fromBytes,
  RATE_UNITS,
  rateToBytes,
  SIZE_UNITS,
  toBytes,
  transferSeconds
} from './units'

const SIZE_NAMES = SIZE_UNITS.map(([u]) => u)
const RATE_NAMES = RATE_UNITS.map(([u]) => u)

function SizeConverter(): React.JSX.Element {
  const [value, setValue] = useSaved<number | string>('Units.value', 1)
  const [unit, setUnit] = useSaved('Units.unit', 'GiB')
  const bytes = toBytes(Number(value) || 0, unit)
  return (
    <Card withBorder p="sm">
      <Title order={6} mb="xs">
        {t('Data size')}
      </Title>
      <Group align="end" mb="sm">
        <NumberInput w={180} min={0} decimalScale={6} value={value} onChange={setValue} />
        <Select
          w={110}
          data={SIZE_NAMES}
          value={unit}
          onChange={(v) => v && setUnit(v)}
          allowDeselect={false}
        />
      </Group>
      <SimpleGrid cols={2} spacing={0}>
        {[
          SIZE_UNITS.filter(([u]) => !u.includes('i')),
          SIZE_UNITS.filter(([u]) => u.includes('i'))
        ].map((col, c) => (
          <Table key={c} verticalSpacing={3} fz="sm">
            <Table.Tbody>
              {col.map(([u]) => (
                <Table.Tr key={u} bg={u === unit ? 'var(--mantine-color-blue-light)' : undefined}>
                  <Table.Td ff="monospace" ta="right" style={{ userSelect: 'text' }}>
                    {fmt(fromBytes(bytes, u))}
                  </Table.Td>
                  <Table.Td c="dimmed" w={60}>
                    {u}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        ))}
      </SimpleGrid>
      <Text size="xs" c="dimmed" mt="xs">
        Left: SI (1 kB = 1000 B, disk vendors, network). Right: IEC (1 KiB = 1024 B, RAM, most OS
        tools).
      </Text>
    </Card>
  )
}

function TransferTime(): React.JSX.Element {
  const [size, setSize] = useSaved<number | string>('Units.size', 50)
  const [sizeUnit, setSizeUnit] = useSaved('Units.sizeUnit', 'GB')
  const [rate, setRate] = useSaved<number | string>('Units.rate', 100)
  const [rateUnit, setRateUnit] = useSaved('Units.rateUnit', 'Mbit/s')
  const [eff, setEff] = useSaved<number | string>('Units.eff', 90)
  const bytes = toBytes(Number(size) || 0, sizeUnit)
  const bps = rateToBytes(Number(rate) || 0, rateUnit) * ((Number(eff) || 100) / 100)
  const secs = transferSeconds(bytes, bps)
  return (
    <Card withBorder p="sm">
      <Title order={6} mb="xs">
        {t('Transfer time')}
      </Title>
      <Stack gap="xs">
        <Group align="end">
          <NumberInput
            label={t('Size')}
            w={140}
            min={0}
            decimalScale={3}
            value={size}
            onChange={setSize}
          />
          <Select
            w={100}
            data={SIZE_NAMES}
            value={sizeUnit}
            onChange={(v) => v && setSizeUnit(v)}
            allowDeselect={false}
          />
        </Group>
        <Group align="end">
          <NumberInput
            label={t('Link speed')}
            w={140}
            min={0}
            decimalScale={3}
            value={rate}
            onChange={setRate}
          />
          <Select
            w={100}
            data={RATE_NAMES}
            value={rateUnit}
            onChange={(v) => v && setRateUnit(v)}
            allowDeselect={false}
          />
          <NumberInput
            label={t('Efficiency')}
            w={110}
            min={1}
            max={100}
            suffix=" %"
            value={eff}
            onChange={setEff}
          />
        </Group>
        <Text size="xl" fw={700}>
          {duration(secs)}
        </Text>
        <Text size="xs" c="dimmed">
          Effective {fmt(bps / 1e6)} MB/s · {fmt((bps * 8) / 1e6)} Mbit/s. Efficiency accounts for
          protocol overhead (TCP/IP and TLS typically leave 90–95%).
        </Text>
      </Stack>
    </Card>
  )
}

function RateConverter(): React.JSX.Element {
  const [value, setValue] = useSaved<number | string>('Units.value2', 1)
  const [unit, setUnit] = useSaved('Units.unit2', 'Gbit/s')
  const bps = rateToBytes(Number(value) || 0, unit)
  return (
    <Card withBorder p="sm">
      <Title order={6} mb="xs">
        {t('Bandwidth')}
      </Title>
      <Group align="end" mb="sm">
        <NumberInput w={180} min={0} decimalScale={6} value={value} onChange={setValue} />
        <Select
          w={110}
          data={RATE_NAMES}
          value={unit}
          onChange={(v) => v && setUnit(v)}
          allowDeselect={false}
        />
      </Group>
      <Table verticalSpacing={3} fz="sm">
        <Table.Tbody>
          {RATE_UNITS.map(([u, f]) => (
            <Table.Tr key={u} bg={u === unit ? 'var(--mantine-color-blue-light)' : undefined}>
              <Table.Td ff="monospace" ta="right">
                {fmt(bps / f)}
              </Table.Td>
              <Table.Td c="dimmed" w={70}>
                {u}
              </Table.Td>
            </Table.Tr>
          ))}
          <Table.Tr>
            <Table.Td ff="monospace" ta="right">
              {fmt(fromBytes(bps * 86400, 'TB'))}
            </Table.Td>
            <Table.Td c="dimmed">{t('TB/day')}</Table.Td>
          </Table.Tr>
        </Table.Tbody>
      </Table>
    </Card>
  )
}

export default function UnitsPage(): React.JSX.Element {
  return (
    <SimpleGrid cols={{ base: 1, lg: 2 }} maw={1100}>
      <SizeConverter />
      <Stack>
        <TransferTime />
        <RateConverter />
      </Stack>
    </SimpleGrid>
  )
}
