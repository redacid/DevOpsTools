import { useCallback, useEffect, useMemo, useState } from 'react'
import { t as tr } from '../../i18n'
import {
  ActionIcon,
  Alert,
  Anchor,
  Badge,
  Button,
  Center,
  Group,
  Modal,
  Radio,
  Stack,
  Switch,
  Table,
  Text,
  TextInput,
  Tooltip
} from '@mantine/core'
import {
  IconDownload,
  IconPlayerPlay,
  IconPlayerSkipForward,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconUpload
} from '@tabler/icons-react'
import type { LoadStrategy, Task } from '../../../../shared/types'
import { ipcError } from '../../ipcError'
import InstallDialog from './InstallDialog'
import TaskDialog from './TaskDialog'
import UpdateAllDialog from './UpdateAllDialog'
import PackageMenu from './PackageMenu'
import { hasUpdate, isRealVersion, setUpdateCount, versionCore } from '../../updates'

const SOURCE_LABEL: Record<string, string> = { github: 'GitHub', package: 'Link' }

const STRATEGIES: [LoadStrategy, string][] = [
  ['REPLACE_ALL', tr('Download and replace all')],
  ['ADD_TO_EXISTING', tr('Download and add to current (may duplicate)')],
  ['ADD_MISSING', tr('Download and add only missing')],
  ['UPDATE_AND_ADD', tr('Update existing and add new (keeps Enabled)')]
]

/** Installed differs from the version selected in the list ("latest" selects nothing specific). */
function isVersionMismatch(installed: string | undefined, selected: string): boolean {
  if (!isRealVersion(installed) || !selected || selected === 'latest') return false
  return versionCore(installed) !== versionCore(selected)
}

function installedColor(v: string | undefined, selected: string): string | undefined {
  if (!v) return 'dimmed'
  if (v === 'Not installed' || v.startsWith('Check error')) return 'red'
  if (v === 'Check disabled') return 'dimmed'
  if (isVersionMismatch(v, selected)) return 'yellow'
  return undefined
}

function DownloadModal(props: {
  onClose: () => void
  onDone: (msg: string) => void
}): React.JSX.Element {
  const [strategy, setStrategy] = useState<LoadStrategy>('ADD_MISSING')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const run = async (): Promise<void> => {
    setBusy(true)
    setError(undefined)
    try {
      const n = await window.api.tasks.download(strategy)
      props.onDone(`Downloaded ${n} packages`)
    } catch (err) {
      setError(ipcError(err))
      setBusy(false)
    }
  }

  return (
    <Modal opened onClose={props.onClose} title={tr('Download package list')}>
      <Stack>
        <Radio.Group value={strategy} onChange={(v) => setStrategy(v as LoadStrategy)}>
          <Stack gap="xs">
            {STRATEGIES.map(([value, label]) => (
              <Radio key={value} value={value} label={label} />
            ))}
          </Stack>
        </Radio.Group>
        {error && (
          <Alert color="red" p="xs">
            {error}
          </Alert>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={props.onClose}>
            {tr('Cancel')}
          </Button>
          <Button loading={busy} onClick={run}>
            {tr('Download')}
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}

export default function TasksPage(): React.JSX.Element {
  const [tasks, setTasks] = useState<Task[]>([])
  const [installed, setInstalled] = useState<Record<string, string>>({})
  const [latest, setLatest] = useState<Record<string, string>>({})
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Task | 'new'>()
  const [deleting, setDeleting] = useState<Task>()
  const [installing, setInstalling] = useState<{ task: Task; latest?: boolean }>()
  const [downloading, setDownloading] = useState(false)
  const [notice, setNotice] = useState<{ ok: boolean; text: string }>()
  const [onlyUpdates, setOnlyUpdates] = useState(false)
  const [updatingAll, setUpdatingAll] = useState(false)

  const refresh = useCallback(async (): Promise<void> => {
    const list = await window.api.tasks.list()
    setTasks(list)
    setInstalled({})
    // Fire version checks per row so the table fills in progressively.
    for (const t of list) {
      window.api.tasks
        .installedVersion(t)
        .then((v) => setInstalled((cur) => ({ ...cur, [t.name]: v })))
      if (t.install_type === 'github' && t.github?.api_url) {
        window.api.github
          .latestTag(t.github.api_url)
          .then((v) => setLatest((cur) => ({ ...cur, [t.name]: v })))
          // Failures (rate limit) are in Logs; '' leaves the column empty but marks the check done.
          .catch(() => setLatest((cur) => ({ ...cur, [t.name]: '' })))
      }
    }
  }, [])

  useEffect(() => {
    // Initial load; refresh only sets state after awaiting IPC.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh()
  }, [refresh])

  const outdated = useMemo(
    () => tasks.filter((t) => hasUpdate(t, installed[t.name], latest[t.name])),
    [tasks, installed, latest]
  )

  // Publish the count for the menu badge once every check it depends on has answered.
  useEffect(() => {
    const pending = tasks.some(
      (t) =>
        t.enabled &&
        t.install_type === 'github' &&
        (installed[t.name] === undefined || latest[t.name] === undefined)
    )
    if (!pending) setUpdateCount(outdated.length)
  }, [tasks, installed, latest, outdated])

  const visible = useMemo(() => {
    const q = query.toLowerCase()
    return tasks
      .filter((t) => !onlyUpdates || outdated.includes(t))
      .filter((t) => !q || `${t.name} ${t.description}`.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [tasks, query, onlyUpdates, outdated])

  const toggleEnabled = async (t: Task, enabled: boolean): Promise<void> => {
    await window.api.tasks.update(t.name, { ...t, enabled })
    setTasks((cur) => cur.map((x) => (x.name === t.name ? { ...x, enabled } : x)))
  }

  const remove = async (): Promise<void> => {
    if (!deleting) return
    await window.api.tasks.remove(deleting.name)
    setDeleting(undefined)
    refresh()
  }

  return (
    <Stack>
      <Group justify="space-between">
        <Group>
          <Button leftSection={<IconDownload size={16} />} onClick={() => setDownloading(true)}>
            {tr('Download package list')}
          </Button>
          <Button variant="default" leftSection={<IconRefresh size={16} />} onClick={refresh}>
            {tr('Refresh')}
          </Button>
          <Button
            variant="default"
            leftSection={<IconPlus size={16} />}
            onClick={() => setEditing('new')}
          >
            {tr('Add')}
          </Button>
          <Button
            variant="light"
            color="orange"
            leftSection={<IconUpload size={16} />}
            disabled={!outdated.length}
            onClick={() => setUpdatingAll(true)}
          >
            {tr('Update all')}
            {outdated.length ? ` (${outdated.length})` : ''}
          </Button>
        </Group>
        <Group>
          <Switch
            label={tr('Only updates')}
            checked={onlyUpdates}
            onChange={(e) => setOnlyUpdates(e.currentTarget.checked)}
          />
          <TextInput
            placeholder={tr('Filter')}
            leftSection={<IconSearch size={16} />}
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
          />
        </Group>
      </Group>

      {notice && (
        <Alert
          color={notice.ok ? 'green' : 'red'}
          p="xs"
          withCloseButton
          onClose={() => setNotice(undefined)}
        >
          {notice.text}
        </Alert>
      )}

      {tasks.length === 0 ? (
        <Center h={200}>
          <Text c="dimmed">{tr('Package list is empty — download it or add a package.')}</Text>
        </Center>
      ) : (
        <Table striped highlightOnHover verticalSpacing={4} layout="fixed">
          <Table.Thead>
            <Table.Tr>
              <Table.Th w="16%">{tr('Name')}</Table.Th>
              <Table.Th>{tr('Description')}</Table.Th>
              <Table.Th w={80}>{tr('Source')}</Table.Th>
              <Table.Th w={150}>{tr('Version')}</Table.Th>
              <Table.Th w={120}>{tr('Installed')}</Table.Th>
              <Table.Th w={80}>{tr('Enabled')}</Table.Th>
              <Table.Th w={140} />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {visible.map((t) => {
              const newer = latest[t.name] && latest[t.name] !== t.install_version
              return (
                <Table.Tr key={t.name}>
                  <Table.Td fw={600}>
                    {t.github?.url ? (
                      <Anchor href={t.github.url} target="_blank" inherit>
                        {t.name}
                      </Anchor>
                    ) : (
                      t.name
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm" lineClamp={2}>
                      {t.description}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm">{SOURCE_LABEL[t.install_type] ?? t.install_type}</Text>
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Text size="sm">{t.install_version}</Text>
                      {newer && (
                        <Tooltip label={tr('Latest release on GitHub')}>
                          <Badge size="xs" color="orange" variant="light">
                            {latest[t.name]}
                          </Badge>
                        </Tooltip>
                      )}
                    </Group>
                  </Table.Td>
                  <Table.Td>
                    <Tooltip
                      label={`Differs from selected version ${t.install_version}`}
                      disabled={!isVersionMismatch(installed[t.name], t.install_version)}
                    >
                      <Text
                        size="sm"
                        fw={
                          isVersionMismatch(installed[t.name], t.install_version) ? 700 : undefined
                        }
                        c={installedColor(installed[t.name], t.install_version)}
                        truncate
                        style={{ whiteSpace: 'nowrap' }}
                      >
                        {installed[t.name] ?? 'Checking...'}
                      </Text>
                    </Tooltip>
                  </Table.Td>
                  <Table.Td>
                    <Switch
                      checked={t.enabled}
                      onChange={(e) => toggleEnabled(t, e.currentTarget.checked)}
                    />
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Tooltip label={t.enabled ? 'Install' : 'Enable the package to install'}>
                        <ActionIcon
                          variant="subtle"
                          color="green"
                          disabled={!t.enabled || !['github', 'package'].includes(t.install_type)}
                          onClick={() => setInstalling({ task: t })}
                          aria-label={tr('Install')}
                        >
                          <IconPlayerPlay size={18} />
                        </ActionIcon>
                      </Tooltip>
                      <Tooltip
                        label={
                          t.install_type !== 'github'
                            ? 'Only GitHub packages have releases'
                            : latest[t.name] === t.install_version
                              ? 'Already the latest release'
                              : `Install latest${latest[t.name] ? ` (${latest[t.name]})` : ''} and update the list`
                        }
                      >
                        <ActionIcon
                          variant="subtle"
                          color="orange"
                          disabled={
                            !t.enabled ||
                            t.install_type !== 'github' ||
                            latest[t.name] === t.install_version
                          }
                          onClick={() => setInstalling({ task: t, latest: true })}
                          aria-label={tr('Install latest')}
                        >
                          <IconPlayerSkipForward size={18} />
                        </ActionIcon>
                      </Tooltip>
                      <PackageMenu
                        task={t}
                        installed={installed[t.name]}
                        onEdit={() => setEditing(t)}
                        onDelete={() => setDeleting(t)}
                        onChanged={refresh}
                      />
                    </Group>
                  </Table.Td>
                </Table.Tr>
              )
            })}
          </Table.Tbody>
        </Table>
      )}

      {installing && (
        <InstallDialog
          task={installing.task}
          latest={installing.latest}
          onClose={(ok) => {
            setInstalling(undefined)
            // "latest" also rewrites install_version in the list, so reload rows, not just versions.
            if (ok) refresh()
          }}
        />
      )}

      {updatingAll && (
        <UpdateAllDialog
          tasks={outdated.map((t) => ({
            task: t,
            installed: installed[t.name],
            latest: latest[t.name]
          }))}
          onClose={(changed) => {
            setUpdatingAll(false)
            if (changed) refresh()
          }}
        />
      )}

      {editing && (
        <TaskDialog
          original={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined)
            refresh()
          }}
        />
      )}

      {downloading && (
        <DownloadModal
          onClose={() => setDownloading(false)}
          onDone={(text) => {
            setDownloading(false)
            setNotice({ ok: true, text })
            refresh()
          }}
        />
      )}

      <Modal
        opened={!!deleting}
        onClose={() => setDeleting(undefined)}
        title={tr('Delete package')}
      >
        <Text mb="md">
          Delete package &quot;{deleting?.name}&quot;? This only removes it from the list.
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={() => setDeleting(undefined)}>
            {tr('Cancel')}
          </Button>
          <Button color="red" onClick={remove}>
            {tr('Delete')}
          </Button>
        </Group>
      </Modal>
    </Stack>
  )
}
