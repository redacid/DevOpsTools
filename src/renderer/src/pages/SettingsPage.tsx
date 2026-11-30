import { useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Group,
  JsonInput,
  Loader,
  PasswordInput,
  Select,
  Stack,
  TextInput
} from '@mantine/core'
import type { Settings } from '../../../shared/types'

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
    await window.api.settings.save({ settings: { ...s, application_patterns } })
    setStatus({ ok: true, text: 'Saved' })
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
