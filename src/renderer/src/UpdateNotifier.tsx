import { useEffect, useState } from 'react'
import { t } from './i18n'
import {
  Anchor,
  Button,
  CloseButton,
  Group,
  Paper,
  Progress,
  Stack,
  Text,
  ThemeIcon
} from '@mantine/core'
import { IconRefresh, IconRocket } from '@tabler/icons-react'
import type { UpdateInfo } from '../../shared/types'
import { ipcError } from './ipcError'

type State =
  | { kind: 'hidden' }
  | { kind: 'available'; info: UpdateInfo; error?: string }
  | { kind: 'installing'; info: UpdateInfo; stage: string; percent?: number }
  | { kind: 'installed'; version: string }

/** Bottom-right card offering, showing and finishing self-updates. */
export default function UpdateNotifier(): React.JSX.Element | null {
  const [state, setState] = useState<State>({ kind: 'hidden' })

  useEffect(() => {
    // Catch up on anything that happened before this window subscribed.
    window.api.update.status().then(({ info, installed }) => {
      if (installed) setState({ kind: 'installed', version: installed })
      else if (info?.available && !info.unsupported) setState({ kind: 'available', info })
    })
    const offs = [
      window.api.update.onAvailable((info) =>
        setState((s) =>
          s.kind === 'installing' ? s : { kind: 'available', info, error: info.error }
        )
      ),
      window.api.update.onInstalling((info) =>
        setState({ kind: 'installing', info, stage: 'Starting…' })
      ),
      window.api.update.onInstalled((version) => setState({ kind: 'installed', version })),
      window.api.install.onProgress((p) => {
        if (p.task !== 'devopstools') return
        setState((s) =>
          s.kind === 'installing'
            ? {
                ...s,
                stage: p.stage ?? s.stage,
                percent: p.stage ? undefined : (p.percent ?? s.percent)
              }
            : s
        )
      })
    ]
    return () => offs.forEach((off) => off())
  }, [])

  if (state.kind === 'hidden') return null

  const install = async (info: UpdateInfo): Promise<void> => {
    setState({ kind: 'installing', info, stage: 'Starting…' })
    try {
      const res = await window.api.update.install()
      if (!res.ok) setState({ kind: 'available', info, error: res.message })
    } catch (err) {
      setState({ kind: 'available', info, error: ipcError(err) })
    }
  }

  const close = (): void => setState({ kind: 'hidden' })

  return (
    <Paper
      withBorder
      shadow="lg"
      radius="md"
      p="md"
      w={380}
      pos="fixed"
      bottom={20}
      right={20}
      style={{ zIndex: 300 }}
    >
      <Group align="start" wrap="nowrap" gap="sm">
        <ThemeIcon
          variant="light"
          color={state.kind === 'installed' ? 'green' : 'blue'}
          size={36}
          radius="md"
        >
          {state.kind === 'installed' ? <IconRefresh size={20} /> : <IconRocket size={20} />}
        </ThemeIcon>
        <Stack gap={6} style={{ flex: 1 }}>
          {state.kind === 'available' && (
            <>
              <Text fw={600}>DevOpsTools {state.info.latest} is available</Text>
              <Text size="sm" c="dimmed">
                You have {state.info.current}.{' '}
                <Anchor href={state.info.releaseUrl} target="_blank" size="sm">
                  {t("What's new")}
                </Anchor>
              </Text>
              {state.error && (
                <Text size="sm" c="red">
                  {state.error}
                </Text>
              )}
              <Group gap="xs" mt={4}>
                {!state.info.unsupported && (
                  <Button size="xs" onClick={() => install(state.info)}>
                    {state.error ? 'Try again' : 'Update now'}
                  </Button>
                )}
                <Button size="xs" variant="default" onClick={close}>
                  {t('Later')}
                </Button>
              </Group>
              {state.info.unsupported && (
                <Text size="xs" c="dimmed">
                  {state.info.unsupported}
                </Text>
              )}
            </>
          )}
          {state.kind === 'installing' && (
            <>
              <Text fw={600}>Updating to {state.info.latest}</Text>
              <Text size="sm" c="dimmed" lineClamp={2}>
                {state.stage}
              </Text>
              <Progress value={(state.percent ?? 1) * 100} animated={state.percent === undefined} />
            </>
          )}
          {state.kind === 'installed' && (
            <>
              <Text fw={600}>Updated to {state.version}</Text>
              <Text size="sm" c="dimmed">
                {t('Restart to start using the new version.')}
              </Text>
              <Group gap="xs" mt={4}>
                <Button size="xs" color="green" onClick={() => window.api.update.restart()}>
                  {t('Restart now')}
                </Button>
                <Button size="xs" variant="default" onClick={close}>
                  {t('Later')}
                </Button>
              </Group>
            </>
          )}
        </Stack>
        {state.kind !== 'installing' && <CloseButton size="sm" onClick={close} />}
      </Group>
    </Paper>
  )
}
