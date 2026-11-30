import { useState } from 'react'
import {
  Alert,
  Button,
  Code,
  CopyButton,
  Group,
  ScrollArea,
  Stack,
  Tabs,
  TextInput
} from '@mantine/core'
import { IconSearch } from '@tabler/icons-react'
import { ipcError } from '../../ipcError'

type Hop = { server: string; response: string }

export default function WhoisPage(): React.JSX.Element {
  const [query, setQuery] = useState('google.com')
  const [hops, setHops] = useState<Hop[]>([])
  const [tab, setTab] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const lookup = async (): Promise<void> => {
    if (!query.trim()) return
    setBusy(true)
    setError(undefined)
    setHops([])
    try {
      const res = await window.api.whois(query)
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
            label="Domain or IP address"
            placeholder="example.com, 8.8.8.8, 2001:4860::8888"
            w={420}
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
          />
          <Button type="submit" loading={busy} leftSection={<IconSearch size={16} />}>
            Lookup
          </Button>
        </Group>
      </form>

      {error && (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      )}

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
