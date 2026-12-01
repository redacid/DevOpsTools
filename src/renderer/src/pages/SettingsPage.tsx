import { useEffect, useState } from 'react'
import { savedLanguage, setLanguage, t, type Language } from '../i18n'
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
import { savedClock, setClock, type ClockFormat } from '../time'

const UPDATE_MODES: [UpdateMode, string, string][] = [
  ['off', t("Don't check for updates"), ''],
  ['notify', t('Check and offer to update'), t('At startup and every 2 hours')],
  [
    'auto',
    t('Update automatically'),
    t(
      'Installs new versions as they appear; deb/rpm may ask for your sudo password, restart when convenient'
    )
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
        {t('Check now')}
      </Button>
      <Text size="sm" c={error ? 'red' : 'dimmed'}>
        {error ??
          (info
            ? `${info.current} (${KIND_LABEL[info.kind]}) · ${t('latest')} ${info.latest} · ${info.available ? t('update available') : t('up to date')}`
            : t('Not checked yet'))}
      </Text>
    </Group>
  )
}

type Field = 'install_path' | 'temp_path' | 'tasks_url'

const FIELDS: [Field, string][] = [
  ['install_path', t('Install path')],
  ['temp_path', t('Temp path')],
  ['tasks_url', t('Package list URL')]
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
        label={t('GitHub token')}
        description={t('Raises GitHub API limit from 60 to 5000 requests/hour')}
        value={s.github_token}
        onChange={(e) => set({ github_token: e.currentTarget.value })}
      />
      <Select
        label={t('Log level')}
        data={['DEBUG', 'INFO', 'WARNING', 'ERROR']}
        value={s.log_level === 'DEV' ? 'DEBUG' : s.log_level}
        onChange={(v) => v && set({ log_level: v as Settings['settings']['log_level'] })}
      />
      <Select
        label={t('Language')}
        description={t('The window reloads to apply the language.')}
        w={260}
        data={[
          { value: 'auto', label: t('System language') },
          { value: 'en', label: 'English' },
          { value: 'uk', label: 'Українська' }
        ]}
        value={savedLanguage()}
        onChange={(v) => v && setLanguage(v as Language)}
        allowDeselect={false}
      />
      <Select
        label={t('Time format')}
        description={t(
          'For date-time pickers and times shown in tools. The window reloads to apply it.'
        )}
        w={260}
        data={[
          { value: 'auto', label: t('System format') },
          { value: '24h', label: t('24-hour (14:30)') },
          { value: '12h', label: t('12-hour (2:30 PM)') }
        ]}
        value={savedClock()}
        onChange={(v) => v && setClock(v as ClockFormat)}
        allowDeselect={false}
      />
      <Card withBorder p="sm">
        <Radio.Group
          label={t('Updates')}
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
          {t('Background')}
        </Text>
        <Stack gap="xs">
          <Checkbox
            label={t('Notify about package updates')}
            description={t(
              'Desktop notification when new versions of your packages appear (checked every 2 hours)'
            )}
            checked={s.notify_package_updates ?? true}
            onChange={(e) => set({ notify_package_updates: e.currentTarget.checked })}
          />
          <Checkbox
            label={t('Keep running in the tray when the window is closed')}
            description={t('Quit from the tray menu. Needs a desktop with a system tray')}
            checked={s.tray_on_close ?? false}
            onChange={(e) => set({ tray_on_close: e.currentTarget.checked })}
          />
          <TextInput
            label={t('Global shortcut')}
            description={t(
              'Shows the window with the page switcher from anywhere. Electron accelerator, e.g. CommandOrControl+Alt+D; empty to turn off. May not work under Wayland.'
            )}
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
            {t('Forget remembered tool inputs')}
          </Button>
        </Stack>
      </Card>
      <JsonInput
        label={t('Application patterns')}
        description={t('Asset glob patterns per OS / arch / install type')}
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
        <Button onClick={save}>{t('Save')}</Button>
        <Button variant="default" onClick={load}>
          {t('Reset')}
        </Button>
      </Group>
    </Stack>
  )
}
