import { useEffect, useState } from 'react'
import { t } from './i18n'
import { Button, Group, Modal, PasswordInput, Stack, Text } from '@mantine/core'

/** Answers main-process sudo password requests. Mounted once at app root. */
export default function SudoPrompt(): React.JSX.Element | null {
  const [req, setReq] = useState<{ id: number; retry: boolean }>()
  const [password, setPassword] = useState('')

  useEffect(() => window.api.sudo.onPrompt(setReq), [])

  if (!req) return null
  const reply = (value: string | null): void => {
    window.api.sudo.reply(req.id, value)
    setReq(undefined)
    setPassword('')
  }

  return (
    <Modal opened onClose={() => reply(null)} title={t('Administrator password')} zIndex={1000}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          reply(password)
        }}
      >
        <Stack>
          <Text size="sm">
            {req.retry ? 'Wrong password, try again.' : 'sudo password is needed to install.'} It is
            kept in memory until the app closes.
          </Text>
          <PasswordInput
            data-autofocus
            value={password}
            onChange={(e) => setPassword(e.currentTarget.value)}
            error={req.retry ? 'Incorrect password' : undefined}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => reply(null)}>
              {t('Cancel')}
            </Button>
            <Button type="submit" disabled={!password}>
              OK
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  )
}
