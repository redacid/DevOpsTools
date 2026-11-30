import { useCallback, useEffect, useMemo, useState } from 'react'
import { t } from '../i18n'
import {
  Alert,
  Badge,
  Button,
  Card,
  Chip,
  Code,
  Group,
  Loader,
  SimpleGrid,
  Stack,
  Switch,
  Table,
  Tabs,
  Text,
  TextInput,
  Title,
  Tooltip
} from '@mantine/core'
import {
  IconDeviceDesktop,
  IconNetwork,
  IconPlugConnected,
  IconRefresh,
  IconRoute,
  IconSearch,
  IconServer,
  IconShieldLock
} from '@tabler/icons-react'
import type { ListenSocket, NetworkInfo, SystemInfo } from '../../../shared/types'
import { ipcError } from '../ipcError'
import { span } from '../time'

const gb = (bytes: number): string => `${(bytes / 1024 ** 3).toFixed(2)} GB`

function bytes(n: number): string {
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  let i = 0
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024
    i++
  }
  return `${n.toFixed(i ? 1 : 0)} ${units[i]}`
}

function KeyValueCard({
  title,
  rows
}: {
  title: string
  rows: [string, string][]
}): React.JSX.Element {
  return (
    <Card withBorder>
      <Title order={5} mb="xs">
        {title}
      </Title>
      <Table>
        <Table.Tbody>
          {rows.map(([k, v]) => (
            <Table.Tr key={k}>
              <Table.Td c="dimmed" w="40%">
                {k}
              </Table.Td>
              <Table.Td style={{ userSelect: 'text' }}>{v}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Card>
  )
}

function Overview({ info, net }: { info: SystemInfo; net?: NetworkInfo }): React.JSX.Element {
  const cards: [string, [string, string][]][] = [
    [
      t('Operating system'),
      [
        ['OS', `${info.osName} ${info.osVersion}`],
        [t('Distribution'), info.distribution],
        [t('Kernel'), info.kernel],
        [t('Architecture'), info.arch],
        [t('Hostname'), net?.hostname ?? '…'],
        [t('Uptime'), span(info.uptime * 1000)]
      ]
    ],
    [
      t('Hardware'),
      [
        [t('CPU'), info.cpuModel],
        [t('Cores'), String(info.cpuCount)],
        [t('Load (1 / 5 / 15 min)'), info.loadavg.map((l) => l.toFixed(2)).join(' / ')],
        [t('Memory total'), gb(info.totalMemory)],
        [t('Memory free'), gb(info.freeMemory)]
      ]
    ],
    [
      t('Packages'),
      [
        [t('DEB support'), info.supportsDeb ? t('yes') : t('no')],
        [t('RPM support'), info.supportsRpm ? t('yes') : t('no')],
        [t('Package managers'), info.packageManagers.join(', ') || '—']
      ]
    ],
    [
      t('User'),
      [
        [t('Name'), info.userName],
        [t('Home'), info.userHome]
      ]
    ]
  ]
  return (
    <SimpleGrid cols={{ base: 1, md: 2 }}>
      {cards.map(([title, rows]) => (
        <KeyValueCard key={title} title={title} rows={rows} />
      ))}
    </SimpleGrid>
  )
}

function Interfaces({ net }: { net: NetworkInfo }): React.JSX.Element {
  const [showVirtual, setShowVirtual] = useState(false)
  const list = net.interfaces.filter((i) => showVirtual || !i.virtual || i.addresses.length > 0)
  const hidden = net.interfaces.length - list.length
  return (
    <Stack>
      <Switch
        label={`${t('Show virtual interfaces without addresses')}${hidden ? ` (${hidden} hidden)` : ''}`}
        checked={showVirtual}
        onChange={(e) => setShowVirtual(e.currentTarget.checked)}
      />
      <SimpleGrid cols={{ base: 1, md: 2 }}>
        {list.map((i) => (
          <Card key={i.name} withBorder p="sm">
            <Group justify="space-between" mb={6}>
              <Group gap={6}>
                <Text fw={700} ff="monospace">
                  {i.name}
                </Text>
                <Badge
                  color={i.state === 'up' ? 'green' : i.state === 'unknown' ? 'gray' : 'red'}
                  variant="light"
                >
                  {i.state}
                </Badge>
                {i.virtual && i.name !== 'lo' && (
                  <Badge color="gray" variant="outline">
                    {t('virtual')}
                  </Badge>
                )}
              </Group>
              <Text size="xs" c="dimmed">
                ↓ {bytes(i.rxBytes)} · ↑ {bytes(i.txBytes)}
              </Text>
            </Group>
            <Stack gap={2} mb={6}>
              {i.addresses.map((a) => (
                <Group key={a.address} gap={6} wrap="nowrap">
                  <Badge size="xs" variant="default" w={44}>
                    {a.family === 'IPv4' ? 'v4' : 'v6'}
                  </Badge>
                  <Text ff="monospace" size="sm" style={{ userSelect: 'text' }}>
                    {a.cidr || a.address}
                  </Text>
                  {a.family === 'IPv4' && (
                    <Text size="xs" c="dimmed">
                      mask {a.netmask}
                    </Text>
                  )}
                </Group>
              ))}
              {i.addresses.length === 0 && (
                <Text size="sm" c="dimmed">
                  {t('No addresses')}
                </Text>
              )}
            </Stack>
            <Group gap="md">
              <Text size="xs" c="dimmed">
                MAC <Code>{i.mac || '—'}</Code>
              </Text>
              <Text size="xs" c="dimmed">
                MTU {i.mtu}
              </Text>
              {i.speed && (
                <Text size="xs" c="dimmed">
                  {i.speed >= 1000 ? `${i.speed / 1000} Gbit/s` : `${i.speed} Mbit/s`}
                </Text>
              )}
            </Group>
          </Card>
        ))}
      </SimpleGrid>
    </Stack>
  )
}

const isLoopback = (a: string): boolean =>
  a.startsWith('127.') || a === '::1' || a === '::ffff:127.0.0.1'
const isWildcard = (a: string): boolean => a === '0.0.0.0' || a === '::'

function Ports({ net }: { net: NetworkInfo }): React.JSX.Element {
  const [sockets, setSockets] = useState<ListenSocket[]>(net.sockets)
  const [protos, setProtos] = useState<string[]>(['tcp', 'udp'])
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return sockets.filter(
      (s) =>
        protos.includes(s.proto.replace('6', '')) &&
        (!q ||
          `${s.address}:${s.port} ${s.process ?? ''} ${s.cmdline ?? ''} ${s.user} ${s.pid ?? ''}`
            .toLowerCase()
            .includes(q))
    )
  }, [sockets, protos, query])
  const unknown = sockets.filter((s) => !s.pid).length

  const resolve = async (): Promise<void> => {
    setBusy(true)
    setError(undefined)
    try {
      setSockets(await window.api.sys.resolveOwners(sockets))
    } catch (err) {
      setError(ipcError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Stack>
      <Group justify="space-between">
        <Group>
          <Chip.Group multiple value={protos} onChange={setProtos}>
            <Group gap={6}>
              <Chip value="tcp" size="xs">
                TCP
              </Chip>
              <Chip value="udp" size="xs">
                UDP
              </Chip>
            </Group>
          </Chip.Group>
          <TextInput
            size="xs"
            w={260}
            placeholder={t('Filter by port, address, process…')}
            leftSection={<IconSearch size={14} />}
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
          />
        </Group>
        {unknown > 0 && (
          <Tooltip
            multiline
            w={300}
            label={t(
              "Sockets of other users' processes (root services) are only visible to root. Runs `ss -tulpn` with sudo to fill them in."
            )}
          >
            <Button
              size="xs"
              variant="light"
              leftSection={<IconShieldLock size={14} />}
              loading={busy}
              onClick={resolve}
            >
              {t('Show all processes (sudo)')} · {unknown} {t('unknown')}
            </Button>
          </Tooltip>
        )}
      </Group>
      {error && (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      )}
      <Card withBorder p={0}>
        <Table striped verticalSpacing={4} fz="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th w={70}>{t('Proto')}</Table.Th>
              <Table.Th>{t('Address')}</Table.Th>
              <Table.Th w={80}>{t('Port')}</Table.Th>
              <Table.Th>{t('Process')}</Table.Th>
              <Table.Th w={110}>{t('User')}</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {visible.map((s) => (
              <Table.Tr key={`${s.proto}-${s.inode}-${s.address}-${s.port}`}>
                <Table.Td>
                  <Badge
                    size="sm"
                    variant="light"
                    color={s.proto.startsWith('tcp') ? 'blue' : 'grape'}
                  >
                    {s.proto}
                  </Badge>
                </Table.Td>
                <Table.Td ff="monospace">
                  <Group gap={6} wrap="nowrap">
                    {s.address}
                    {isLoopback(s.address) ? (
                      <Badge size="xs" color="gray" variant="outline">
                        {t('local only')}
                      </Badge>
                    ) : isWildcard(s.address) ? (
                      <Tooltip
                        label={t(
                          'Bound to every interface: reachable from the network unless a firewall blocks it'
                        )}
                      >
                        <Badge size="xs" color="orange" variant="light">
                          {t('all interfaces')}
                        </Badge>
                      </Tooltip>
                    ) : null}
                  </Group>
                </Table.Td>
                <Table.Td ff="monospace" fw={600}>
                  {s.port}
                </Table.Td>
                <Table.Td>
                  {s.process ? (
                    <Tooltip
                      label={s.cmdline || s.process}
                      disabled={!s.cmdline}
                      multiline
                      maw={500}
                    >
                      <Text size="sm" span>
                        {s.process}{' '}
                        <Text span c="dimmed" size="xs">
                          pid {s.pid}
                        </Text>
                      </Text>
                    </Tooltip>
                  ) : (
                    <Text size="sm" c="dimmed">
                      —
                    </Text>
                  )}
                </Table.Td>
                <Table.Td>{s.user}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Card>
      <Text size="xs" c="dimmed">
        {t('TCP sockets in LISTEN state and UDP sockets bound without a peer, from /proc/net.')}
      </Text>
    </Stack>
  )
}

function Routes({ net }: { net: NetworkInfo }): React.JSX.Element {
  const [family, setFamily] = useState<string[]>(['4', '6'])
  const routes = net.routes.filter((r) => family.includes(String(r.family)))
  return (
    <Stack>
      <Chip.Group multiple value={family} onChange={setFamily}>
        <Group gap={6}>
          <Chip value="4" size="xs">
            IPv4
          </Chip>
          <Chip value="6" size="xs">
            IPv6
          </Chip>
        </Group>
      </Chip.Group>
      <Card withBorder p={0}>
        <Table striped verticalSpacing={4} fz="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{t('Destination')}</Table.Th>
              <Table.Th>{t('Gateway')}</Table.Th>
              <Table.Th>{t('Interface')}</Table.Th>
              <Table.Th w={80}>{t('Metric')}</Table.Th>
              <Table.Th w={80}>
                <Tooltip label={t('U up, G via gateway, H host route, R reject')}>
                  <span>{t('Flags')}</span>
                </Tooltip>
              </Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {routes.map((r, i) => {
              const isDefault = r.destination === '0.0.0.0/0' || r.destination === '::/0'
              return (
                <Table.Tr key={i} bg={isDefault ? 'var(--mantine-color-blue-light)' : undefined}>
                  <Table.Td ff="monospace">
                    {r.destination}
                    {isDefault && (
                      <Badge size="xs" ml={6}>
                        {t('default')}
                      </Badge>
                    )}
                  </Table.Td>
                  <Table.Td
                    ff="monospace"
                    c={/^(0\.0\.0\.0|::)$/.test(r.gateway) ? 'dimmed' : undefined}
                  >
                    {/^(0\.0\.0\.0|::)$/.test(r.gateway) ? 'on-link' : r.gateway}
                  </Table.Td>
                  <Table.Td ff="monospace">{r.iface}</Table.Td>
                  <Table.Td>{r.metric}</Table.Td>
                  <Table.Td ff="monospace">{r.flags}</Table.Td>
                </Table.Tr>
              )
            })}
          </Table.Tbody>
        </Table>
      </Card>
    </Stack>
  )
}

function DnsAndNeighbours({ net }: { net: NetworkInfo }): React.JSX.Element {
  const stub = net.dns.nameservers.every((n) => n.startsWith('127.'))
  return (
    <SimpleGrid cols={{ base: 1, md: 2 }}>
      <KeyValueCard
        title="DNS"
        rows={[
          [t('Nameservers (resolv.conf)'), net.dns.nameservers.join(', ') || '—'],
          ...(stub && net.dns.upstream.length
            ? ([[t('Upstream (systemd-resolved)'), net.dns.upstream.join(', ')]] as [
                string,
                string
              ][])
            : []),
          [t('Search domains'), net.dns.search.join(', ') || '—']
        ]}
      />
      <Card withBorder>
        <Title order={5} mb="xs">
          {t('Neighbours (ARP)')}
        </Title>
        <Table fz="sm">
          <Table.Tbody>
            {net.neighbors.map((n) => (
              <Table.Tr key={n.ip + n.iface}>
                <Table.Td ff="monospace">{n.ip}</Table.Td>
                <Table.Td ff="monospace" c="dimmed">
                  {n.mac}
                </Table.Td>
                <Table.Td ff="monospace">{n.iface}</Table.Td>
              </Table.Tr>
            ))}
            {net.neighbors.length === 0 && (
              <Table.Tr>
                <Table.Td c="dimmed">{t('No entries')}</Table.Td>
              </Table.Tr>
            )}
          </Table.Tbody>
        </Table>
      </Card>
    </SimpleGrid>
  )
}

export default function SystemInfoPage(): React.JSX.Element {
  const [info, setInfo] = useState<SystemInfo>()
  const [net, setNet] = useState<NetworkInfo>()
  const [error, setError] = useState<string>()
  const [tab, setTab] = useState<string | null>('overview')
  // Bumped on refresh so the ports table drops owners resolved with sudo for the old list.
  const [loads, setLoads] = useState(0)

  const load = useCallback((): void => {
    setError(undefined)
    setLoads((n) => n + 1)
    window.api.sys.info().then(setInfo)
    window.api.sys
      .network()
      .then(setNet)
      .catch((err) => setError(ipcError(err)))
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load; state is set after IPC resolves
  useEffect(load, [load])

  if (!info) return <Loader />

  const listening = net?.sockets.length ?? 0
  return (
    <Tabs value={tab} onChange={setTab} keepMounted={false}>
      <Group justify="space-between" mb="md" wrap="nowrap">
        <Tabs.List>
          <Tabs.Tab value="overview" leftSection={<IconDeviceDesktop size={16} />}>
            {t('Overview')}
          </Tabs.Tab>
          <Tabs.Tab value="interfaces" leftSection={<IconNetwork size={16} />}>
            {t('Interfaces')}{' '}
            {net && (
              <Badge size="xs" variant="light">
                {net.interfaces.length}
              </Badge>
            )}
          </Tabs.Tab>
          <Tabs.Tab value="ports" leftSection={<IconPlugConnected size={16} />}>
            {t('Listening ports')}{' '}
            {net && (
              <Badge size="xs" variant="light">
                {listening}
              </Badge>
            )}
          </Tabs.Tab>
          <Tabs.Tab value="routes" leftSection={<IconRoute size={16} />}>
            {t('Routes')}
          </Tabs.Tab>
          <Tabs.Tab value="dns" leftSection={<IconServer size={16} />}>
            {t('DNS & neighbours')}
          </Tabs.Tab>
        </Tabs.List>
        <Button size="xs" variant="default" leftSection={<IconRefresh size={14} />} onClick={load}>
          {t('Refresh')}
        </Button>
      </Group>
      {error && (
        <Alert color="red" p="xs" mb="md">
          {error}
        </Alert>
      )}
      <Tabs.Panel value="overview">
        <Overview info={info} net={net} />
      </Tabs.Panel>
      {net ? (
        <>
          <Tabs.Panel value="interfaces">
            <Interfaces net={net} />
          </Tabs.Panel>
          <Tabs.Panel value="ports">
            <Ports key={loads} net={net} />
          </Tabs.Panel>
          <Tabs.Panel value="routes">
            <Routes net={net} />
          </Tabs.Panel>
          <Tabs.Panel value="dns">
            <DnsAndNeighbours net={net} />
          </Tabs.Panel>
        </>
      ) : (
        tab !== 'overview' && <Loader />
      )}
    </Tabs>
  )
}
