import { useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Group,
  JsonInput,
  Loader,
  PasswordInput,
  Radio,
  Select,
  Stack,
  Text,
  TextInput
} from '@mantine/core'
import type { Settings, UpdateInfo, UpdateMode } from '../../../shared/types'
import { ipcError } from '../ipcError'
import { clearSaved } from '../saved'

const UPDATE_MODES: [UpdateMode, string, string][] = [
  ['off', "Don't check for updates", ''],
  ['notify', 'Check and offer to update', 'At startup and every 2 hours'],
  [
    'auto',
    'Update automatically',
    'Installs new versions as they appear; deb/rpm may ask for your sudo password, restart when convenient'
  ]
]

const KIND_LABEL: Record<UpdateInfo['kind'], string> = {
  deb: 'deb package',
  rpm: 'rpm package',
  appimage: 'AppImage',
  dev: 'source checkout',
  unknown: 'unknown install'
}

/** Current/latest version and a manual check, next to the update mode. */
function UpdateStatus(): React.JSX.Element {
  const [info, setInfo] = useState<UpdateInfo>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  useEffect(() => {
    window.api.update.status().then((s) => setInfo(s.info))
  }, [])
  const check = async (): Promise<void> => {
    setBusy(true)
    setError(undefined)
    try {
      setInfo(await window.api.update.check())
    } catch (err) {
      setError(ipcError(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Group gap="sm">
      <Button size="xs" variant="default" loading={busy} onClick={check}>
        Check now
      </Button>
      <Text size="sm" c={error ? 'red' : 'dimmed'}>
        {error ??
          (info
            ? `${info.current} (${KIND_LABEL[info.kind]}) · latest ${info.latest}${info.available ? ' · update available' : ' · up to date'}`
            : 'Not checked yet')}
      </Text>
    </Group>
  )
}

type Field = 'install_path' | 'temp_path' | 'tasks_url'

const FIELDS: [Field, string][] = [
  ['install_path', 'Install path'],
  ['temp_path', 'Temp path'],
  ['tasks_url', 'Package list URL']
]

export default function SettingsPage(): React.JSX.Element {
  const [settings, setSettings] = useState<Settings>()
  const [patterns, setPatterns] = useState('')
  const [status, setStatus] = useState<{ ok: boolean; text: string }>()

  const load = (): void => {
    window.api.settings.get().then((s) => {
      setSettings(s)
      setPatterns(JSON.stringify(s.settings.application_patterns, null, 2))
      setStatus(undefined)
    })
  }
  useEffect(load, [])

  if (!settings) return <Loader />
  const s = settings.settings
  const set = (patch: Partial<Settings['settings']>): void =>
    setSettings({ settings: { ...s, ...patch } })

  const save = async (): Promise<void> => {
    let application_patterns: Settings['settings']['application_patterns']
    try {
      application_patterns = JSON.parse(patterns)
    } catch {
      setStatus({ ok: false, text: 'Application patterns: invalid JSON' })
      return
    }
    const r = await window.api.settings.save({ settings: { ...s, application_patterns } })
    setStatus(
      r.hotkeyError
        ? { ok: false, text: `Saved, but ${r.hotkeyError}` }
        : { ok: true, text: 'Saved' }
    )
  }

  return (
    <Stack maw={800}>
      {FIELDS.map(([key, label]) => (
        <TextInput
          key={key}
          label={label}
          value={s[key]}
          onChange={(e) => set({ [key]: e.currentTarget.value })}
        />
      ))}
      <PasswordInput
        label="GitHub token"
        description="Raises GitHub API limit from 60 to 5000 requests/hour"
        value={s.github_token}
        onChange={(e) => set({ github_token: e.currentTarget.value })}
      />
      <Select
        label="Log level"
        data={['DEBUG', 'INFO', 'WARNING', 'ERROR']}
        value={s.log_level === 'DEV' ? 'DEBUG' : s.log_level}
        onChange={(v) => v && set({ log_level: v as Settings['settings']['log_level'] })}
      />
      <Card withBorder p="sm">
        <Radio.Group
          label="Updates"
          value={s.update_mode ?? 'notify'}
          onChange={(v) => set({ update_mode: v as UpdateMode })}
        >
          <Stack gap="xs" mt="xs" mb="sm">
            {UPDATE_MODES.map(([value, label, hint]) => (
              <Radio key={value} value={value} label={label} description={hint || undefined} />
            ))}
          </Stack>
        </Radio.Group>
        <UpdateStatus />
      </Card>
      <Card withBorder p="sm">
        <Text size="sm" fw={500} mb="xs">
          Background
        </Text>
        <Stack gap="xs">
          <Checkbox
            label="Notify about package updates"
            description="Desktop notification when new versions of your packages appear (checked every 2 hours)"
            checked={s.notify_package_updates ?? true}
            onChange={(e) => set({ notify_package_updates: e.currentTarget.checked })}
          />
          <Checkbox
            label="Keep running in the tray when the window is closed"
            description="Quit from the tray menu. Needs a desktop with a system tray"
            checked={s.tray_on_close ?? false}
            onChange={(e) => set({ tray_on_close: e.currentTarget.checked })}
          />
          <TextInput
            label="Global shortcut"
            description="Shows the window with the page switcher from anywhere. Electron accelerator, e.g. CommandOrControl+Alt+D; empty to turn off. May not work under Wayland."
            w={420}
            value={s.global_hotkey ?? 'CommandOrControl+Alt+D'}
            onChange={(e) => set({ global_hotkey: e.currentTarget.value })}
          />
          <Button
            size="xs"
            variant="default"
            w="fit-content"
            onClick={() =>
              setStatus({ ok: true, text: `Forgot ${clearSaved()} remembered tool inputs` })
            }
          >
            Forget remembered tool inputs
          </Button>
        </Stack>
      </Card>
      <JsonInput
        label="Application patterns"
        description="Asset glob patterns per OS / arch / install type"
        autosize
        minRows={8}
        maxRows={24}
        formatOnBlur
        value={patterns}
        onChange={setPatterns}
      />
      {status && (
        <Alert color={status.ok ? 'green' : 'red'} p="xs">
          {status.text}
        </Alert>
      )}
      <Group>
        <Button onClick={save}>Save</Button>
        <Button variant="default" onClick={load}>
          Reset
        </Button>
      </Group>
    </Stack>
  )
}
