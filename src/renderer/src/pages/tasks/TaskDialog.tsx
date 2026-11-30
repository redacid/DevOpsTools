import { useEffect, useState } from 'react'
import { t } from '../../i18n'
import {
  Alert,
  Button,
  Checkbox,
  Group,
  Loader,
  Modal,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput
} from '@mantine/core'
import { IconBrandGithub, IconWand } from '@tabler/icons-react'
import type { AfterCmd, ReleaseAsset, Task } from '../../../../shared/types'
import { ipcError } from '../../ipcError'

const emptyCmd = (): AfterCmd => ({ flag: false, sudo: false, cmd: '' })

const newTask = (): Task => ({
  name: '',
  description: '',
  binary_name: '',
  install_type: 'github',
  version_cmd: '--version',
  enabled: true,
  install_version: '',
  disable_version_check: false
})

/** Ensures the sub-object for the current install type exists, so the form can bind to it. */
function withTypeBlock(t: Task): Task {
  if (t.install_type === 'github' && !t.github) {
    return { ...t, github: { url: '', api_url: '', parse_release_notes: false } }
  }
  if (t.install_type === 'package' && !t.package) {
    return { ...t, package: { link: '' } }
  }
  return t
}

function AfterCmdField(props: {
  label: string
  value: AfterCmd | undefined
  onChange: (v: AfterCmd) => void
}): React.JSX.Element {
  const v = props.value ?? emptyCmd()
  return (
    <Stack gap={6}>
      <Group>
        <Checkbox
          label={props.label}
          checked={v.flag}
          onChange={(e) => props.onChange({ ...v, flag: e.currentTarget.checked })}
        />
        <Checkbox
          label={t('with sudo')}
          disabled={!v.flag}
          checked={v.sudo}
          onChange={(e) => props.onChange({ ...v, sudo: e.currentTarget.checked })}
        />
      </Group>
      {v.flag && (
        <TextInput
          placeholder={t('command')}
          value={v.cmd}
          onChange={(e) => props.onChange({ ...v, cmd: e.currentTarget.value })}
        />
      )}
    </Stack>
  )
}

interface Props {
  /** undefined = add mode */
  original?: Task
  onClose: () => void
  onSaved: () => void
}

export default function TaskDialog({ original, onClose, onSaved }: Props): React.JSX.Element {
  const [task, setTask] = useState<Task>(() =>
    withTypeBlock(structuredClone(original ?? newTask()))
  )
  const [tags, setTags] = useState<string[]>([])
  const [assets, setAssets] = useState<ReleaseAsset[]>([])
  const [installed, setInstalled] = useState<string>()
  const [busy, setBusy] = useState<string>()
  const [error, setError] = useState<string>()

  const set = (patch: Partial<Task>): void => setTask((t) => withTypeBlock({ ...t, ...patch }))
  const gh = task.github
  const pkg = task.package
  const setGh = (patch: Partial<NonNullable<Task['github']>>): void =>
    setTask((t) => ({ ...t, github: { ...t.github!, ...patch } }))
  const setPkg = (patch: Partial<NonNullable<Task['package']>>): void =>
    setTask((t) => ({ ...t, package: { ...t.package!, ...patch } }))

  const loadAssets = async (t: Task, tag: string): Promise<void> => {
    setBusy('Loading release files...')
    try {
      const list = await window.api.github.assets(t, tag)
      setAssets(list)
      // Keep the saved file if it's still offered for this version, else take the best match.
      const keep = list.find((a) => a.name === t.github?.asset) ?? list[0]
      setTask((cur) => ({
        ...cur,
        github: { ...cur.github!, asset: keep?.name, asset_type: keep?.type }
      }))
    } catch (err) {
      setError(ipcError(err))
    } finally {
      setBusy(undefined)
    }
  }

  const loadVersions = async (t: Task): Promise<void> => {
    if (!t.github?.api_url) return
    setError(undefined)
    setBusy('Loading versions...')
    try {
      const list = await window.api.github.tags(t.github.api_url)
      setTags(list)
      const tag = list.includes(t.install_version) ? t.install_version : list[0]
      if (!tag) return setError('No releases found')
      setTask((cur) => ({ ...cur, install_version: tag }))
      await loadAssets(t, tag)
    } catch (err) {
      setError(ipcError(err))
    } finally {
      setBusy(undefined)
    }
  }

  useEffect(() => {
    if (!original) return
    window.api.tasks.installedVersion(original).then(setInstalled)
    // State updates here happen after awaited IPC, not synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (original.install_type === 'github') loadVersions(withTypeBlock(structuredClone(original)))
    // Run once per opened task.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [quickUrl, setQuickUrl] = useState('')
  const [quickNote, setQuickNote] = useState<{ ok: boolean; text: string }>()

  /** New package from a repo URL: fills the form, then loads versions and files as usual. */
  const quickFill = async (): Promise<void> => {
    setError(undefined)
    setQuickNote(undefined)
    setBusy('Reading repository...')
    try {
      const s = await window.api.github.suggest(quickUrl)
      const next = withTypeBlock({
        ...task,
        name: s.name,
        binary_name: s.name,
        description: s.description,
        install_type: 'github',
        install_version: s.latest,
        github: {
          url: s.url,
          api_url: s.apiUrl,
          parse_release_notes: s.parseReleaseNotes,
          asset: s.asset?.name,
          asset_type: s.asset?.type
        }
      })
      setTask(next)
      setQuickNote(
        s.asset
          ? {
              ok: true,
              text: `Latest ${s.latest}: ${s.asset.name}${s.parseReleaseNotes ? ' (from the release notes)' : ''}. Check the binary name and version command.`
            }
          : {
              ok: false,
              text: `Latest ${s.latest} has no file matching this system; pick one below or adjust the application patterns in Settings.`
            }
      )
      setBusy(undefined)
      await loadVersions(next)
    } catch (err) {
      setError(ipcError(err))
      setBusy(undefined)
    }
  }

  const onRepoUrlBlur = async (): Promise<void> => {
    if (gh?.url) setGh({ api_url: await window.api.github.apiUrl(gh.url) })
  }

  const save = async (): Promise<void> => {
    if (!task.name.trim()) return setError('Name is required')
    // Persist only the block for the selected type.
    const out: Task = { ...task, name: task.name.trim() }
    if (out.install_type !== 'github') delete out.github
    if (out.install_type !== 'package') delete out.package
    try {
      if (original) await window.api.tasks.update(original.name, out)
      else await window.api.tasks.add(out)
      onSaved()
    } catch (err) {
      setError(ipcError(err))
    }
  }

  return (
    <Modal
      opened
      onClose={onClose}
      title={original ? `Edit ${original.name}` : 'Add package'}
      size="xl"
    >
      <Stack>
        {!original && (
          <Stack gap={6}>
            <Group align="end" wrap="nowrap">
              <TextInput
                style={{ flex: 1 }}
                label={t('Quick add from GitHub')}
                placeholder="https://github.com/owner/repo"
                leftSection={<IconBrandGithub size={16} />}
                value={quickUrl}
                onChange={(e) => setQuickUrl(e.currentTarget.value)}
                onKeyDown={(e) => e.key === 'Enter' && quickUrl.trim() && quickFill()}
              />
              <Button
                variant="light"
                leftSection={<IconWand size={16} />}
                disabled={!quickUrl.trim() || !!busy}
                onClick={quickFill}
              >
                {t('Fill in')}
              </Button>
            </Group>
            {quickNote && (
              <Text size="sm" c={quickNote.ok ? 'green' : 'orange'}>
                {quickNote.text}
              </Text>
            )}
          </Stack>
        )}
        <SimpleGrid cols={2}>
          <TextInput
            label={t('Name')}
            required
            value={task.name}
            onChange={(e) => set({ name: e.currentTarget.value })}
          />
          <TextInput
            label={t('Binary name')}
            placeholder={t('Leave empty to use package name')}
            value={task.binary_name}
            onChange={(e) => set({ binary_name: e.currentTarget.value })}
          />
        </SimpleGrid>
        <TextInput
          label={t('Description')}
          value={task.description}
          onChange={(e) => set({ description: e.currentTarget.value })}
        />
        <SimpleGrid cols={2}>
          <TextInput
            label={t('Version check command')}
            value={task.version_cmd}
            onChange={(e) => set({ version_cmd: e.currentTarget.value })}
          />
          <TextInput
            label={t('Version regex (optional)')}
            description={t('First capture group is the version')}
            value={task.version_pattern ?? ''}
            onChange={(e) => set({ version_pattern: e.currentTarget.value || undefined })}
          />
        </SimpleGrid>
        <Group>
          <Checkbox
            label={t('Disable version check')}
            checked={!!task.disable_version_check}
            onChange={(e) => set({ disable_version_check: e.currentTarget.checked })}
          />
          <Checkbox
            label={t('Enabled')}
            checked={task.enabled}
            onChange={(e) => set({ enabled: e.currentTarget.checked })}
          />
          {installed && (
            <Text size="sm" c="dimmed">
              Installed: {installed}
            </Text>
          )}
        </Group>

        <SegmentedControl
          data={[
            { value: 'github', label: t('GitHub release') },
            { value: 'package', label: t('Package link') }
          ]}
          value={task.install_type}
          onChange={(v) => set({ install_type: v })}
        />

        {task.install_type === 'github' && gh && (
          <>
            <SimpleGrid cols={2}>
              <TextInput
                label={t('Repository URL')}
                placeholder="https://github.com/owner/repo"
                value={gh.url}
                onChange={(e) => setGh({ url: e.currentTarget.value })}
                onBlur={onRepoUrlBlur}
              />
              <TextInput
                label="GitHub API URL"
                value={gh.api_url}
                onChange={(e) => setGh({ api_url: e.currentTarget.value })}
              />
            </SimpleGrid>
            <Group align="end">
              <Checkbox
                label={t('Parse release notes for download links')}
                checked={gh.parse_release_notes}
                onChange={(e) => setGh({ parse_release_notes: e.currentTarget.checked })}
              />
              <Button
                variant="light"
                size="xs"
                disabled={!gh.api_url || !!busy}
                onClick={() => loadVersions(task)}
              >
                {t('Load versions')}
              </Button>
              {busy && (
                <Group gap={6}>
                  <Loader size="xs" />
                  <Text size="sm">{busy}</Text>
                </Group>
              )}
            </Group>
            <SimpleGrid cols={2}>
              <Select
                label={t('Version to install')}
                searchable
                data={tags.length ? tags : [task.install_version].filter(Boolean)}
                value={task.install_version || null}
                onChange={(v) => {
                  if (!v) return
                  set({ install_version: v })
                  loadAssets(task, v)
                }}
              />
              <Select
                label={t('Installation file')}
                description={gh.asset_type && `type: ${gh.asset_type}`}
                data={(assets.length ? assets.map((a) => a.name) : [gh.asset ?? '']).filter(
                  Boolean
                )}
                value={gh.asset ?? null}
                onChange={(v) => {
                  const a = assets.find((x) => x.name === v)
                  if (a) setGh({ asset: a.name, asset_type: a.type })
                }}
              />
            </SimpleGrid>
            <AfterCmdField
              label={t('Run command after install')}
              value={gh.after_install_cmd}
              onChange={(v) => setGh({ after_install_cmd: v })}
            />
          </>
        )}

        {task.install_type === 'package' && pkg && (
          <>
            <SimpleGrid cols={2}>
              <TextInput
                label={t('Package link')}
                placeholder="https://.../tool-linux-amd64.tar.gz"
                value={pkg.link}
                onChange={(e) => setPkg({ link: e.currentTarget.value })}
              />
              <TextInput
                label={t('Version label')}
                value={task.install_version}
                onChange={(e) => set({ install_version: e.currentTarget.value })}
              />
              <TextInput
                label={t('SHA-256 (optional)')}
                description={t(
                  "Digest, or https URL of a checksum file (sha256sum / SHA256SUMS format); the download is refused if it doesn't match"
                )}
                styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)' } }}
                value={pkg.sha256 ?? ''}
                onChange={(e) => setPkg({ sha256: e.currentTarget.value.trim() || undefined })}
              />
            </SimpleGrid>
            <AfterCmdField
              label={t('Run command after unpack (instead of copying binary)')}
              value={pkg.after_unpack_install_cmd}
              onChange={(v) => setPkg({ after_unpack_install_cmd: v })}
            />
            <AfterCmdField
              label={t('Run command after install')}
              value={pkg.after_install_cmd}
              onChange={(v) => setPkg({ after_install_cmd: v })}
            />
          </>
        )}

        {error && (
          <Alert color="red" p="xs">
            {error}
          </Alert>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button onClick={save}>{original ? 'Save' : 'Add'}</Button>
        </Group>
      </Stack>
    </Modal>
  )
}
