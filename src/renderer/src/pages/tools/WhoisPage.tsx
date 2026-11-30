import { useSaved } from '../../saved'
import { t } from '../../i18n'
import { useState } from 'react'
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Code,
  CopyButton,
  Group,
  ScrollArea,
  Stack,
  Table,
  Tabs,
  Text,
  TextInput,
  Tooltip
} from '@mantine/core'
import { IconSearch } from '@tabler/icons-react'
import { ipcError } from '../../ipcError'
import { DAY, fmtDate, Hop, span, summarise, Summary } from './whois'

/** Created → expires bar with today and the last update marked. */
function Lifecycle({
  dates,
  now
}: {
  dates: Summary['dates']
  now: number
}): React.JSX.Element | null {
  const { created, updated, expires } = dates
  if (!created && !expires) return null
  const start = created ?? Math.min(now, expires!) - 365 * DAY
  const end = Math.max(expires ?? now, now)
  const at = (t: number): string => `${((t - start) / (end - start || 1)) * 100}%`
  const left = expires ? expires - now : undefined
  const color =
    left === undefined
      ? 'blue'
      : left < 0
        ? 'red'
        : left < 30 * DAY
          ? 'red'
          : left < 90 * DAY
            ? 'yellow'
            : 'green'

  return (
    <Stack gap={6}>
      <Group gap="xs">
        {created && <Badge variant="light">Registered {span(now - created)} ago</Badge>}
        {left !== undefined && (
          <Badge variant="light" color={color}>
            {left < 0 ? `Expired ${span(left)} ago` : `Expires in ${span(left)}`}
          </Badge>
        )}
      </Group>
      <Box pos="relative" h={34} mt={4}>
        <Box
          pos="absolute"
          top={8}
          h={8}
          w="100%"
          style={{ borderRadius: 4, background: 'var(--mantine-color-default-border)' }}
        />
        <Box
          pos="absolute"
          top={8}
          h={8}
          style={{
            left: 0,
            width: at(Math.min(now, end)),
            borderRadius: 4,
            background: `var(--mantine-color-${color}-filled)`
          }}
        />
        {updated && (
          <Tooltip label={`Updated ${fmtDate(updated)}`}>
            <Box
              pos="absolute"
              top={4}
              w={3}
              h={16}
              style={{ left: at(updated), background: 'var(--mantine-color-gray-5)' }}
            />
          </Tooltip>
        )}
        <Tooltip label={`Today ${fmtDate(now)}`}>
          <Box
            pos="absolute"
            top={2}
            w={4}
            h={20}
            style={{
              left: `calc(${at(now)} - 2px)`,
              background: 'var(--mantine-color-orange-filled)',
              borderRadius: 2
            }}
          />
        </Tooltip>
      </Box>
      <Group justify="space-between" fz="xs" ff="monospace" mt={-12}>
        <Text inherit c="dimmed">
          {created ? `created ${fmtDate(created)}` : ''}
        </Text>
        <Text inherit c="dimmed">
          {expires ? `expires ${fmtDate(expires)}` : ''}
        </Text>
      </Group>
    </Stack>
  )
}

function SummaryCard({ hops, now }: { hops: Hop[]; now: number }): React.JSX.Element | null {
  const s = summarise(hops)
  if (!s.text.length && !s.lists.length && !Object.keys(s.dates).length) return null
  return (
    <Card withBorder p="sm">
      <Stack gap="sm">
        <Lifecycle dates={s.dates} now={now} />
        {(s.text.length > 0 || s.lists.length > 0) && (
          <Table verticalSpacing={3} fz="sm">
            <Table.Tbody>
              {s.text.map(([k, v]) => (
                <Table.Tr key={k}>
                  <Table.Td c="dimmed" w={130}>
                    {t(k)}
                  </Table.Td>
                  <Table.Td style={{ userSelect: 'text' }}>{v}</Table.Td>
                </Table.Tr>
              ))}
              {s.lists.map(([k, v]) => (
                <Table.Tr key={k}>
                  <Table.Td c="dimmed">{t(k)}</Table.Td>
                  <Table.Td>
                    <Group gap={4}>
                      {v.map((x) => (
                        <Badge key={x} variant="default" tt="none" ff="monospace">
                          {x}
                        </Badge>
                      ))}
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
      </Stack>
    </Card>
  )
}

export default function WhoisPage(): React.JSX.Element {
  const [query, setQuery] = useSaved('Whois.query', 'google.com')
  const [hops, setHops] = useState<Hop[]>([])
  const [tab, setTab] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [fetchedAt, setFetchedAt] = useState(0)
  const [error, setError] = useState<string>()

  const lookup = async (): Promise<void> => {
    if (!query.trim()) return
    setBusy(true)
    setError(undefined)
    setHops([])
    try {
      const res = await window.api.whois(query)
      setFetchedAt(Date.now())
      setHops(res)
      // The last hop is the most specific answer (registrar / RIR).
      setTab(res.at(-1)?.server ?? null)
    } catch (err) {
      setError(ipcError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Stack>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          lookup()
        }}
      >
        <Group align="end">
          <TextInput
            label={t('Domain or IP address')}
            placeholder="example.com, 8.8.8.8, 2001:4860::8888"
            w={420}
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
          />
          <Button type="submit" loading={busy} leftSection={<IconSearch size={16} />}>
            {t('Lookup')}
          </Button>
        </Group>
      </form>

      {error && (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      )}

      {hops.length > 0 && <SummaryCard hops={hops} now={fetchedAt} />}

      {hops.length > 0 && (
        <Tabs value={tab} onChange={setTab}>
          <Tabs.List>
            {hops.map((h) => (
              <Tabs.Tab key={h.server} value={h.server}>
                {h.server}
              </Tabs.Tab>
            ))}
          </Tabs.List>
          {hops.map((h) => (
            <Tabs.Panel key={h.server} value={h.server} pt="xs">
              <Group justify="flex-end" mb={4}>
                <CopyButton value={h.response}>
                  {({ copied, copy }) => (
                    <Button size="xs" variant="subtle" onClick={copy}>
                      {copied ? 'Copied' : 'Copy'}
                    </Button>
                  )}
                </CopyButton>
              </Group>
              <ScrollArea h="calc(100vh - 260px)">
                <Code block style={{ userSelect: 'text' }}>
                  {h.response.trim()}
                </Code>
              </ScrollArea>
            </Tabs.Panel>
          ))}
        </Tabs>
      )}
    </Stack>
  )
}
