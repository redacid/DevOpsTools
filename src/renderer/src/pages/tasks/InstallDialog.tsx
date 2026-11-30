import { useEffect, useMemo, useRef, useState } from 'react'
import { t } from '../../i18n'
import {
  Alert,
  Button,
  Code,
  Group,
  List,
  Loader,
  Modal,
  Progress,
  ScrollArea,
  Stack,
  Text
} from '@mantine/core'
import type { InstallPlan, InstallResult, Task } from '../../../../shared/types'
import { ipcError } from '../../ipcError'

interface Props {
  task: Task
  /** Install the newest GitHub release instead of install_version, then save it to the list. */
  latest?: boolean
  onClose: (installed: boolean) => void
}

export default function InstallDialog({ task, latest, onClose }: Props): React.JSX.Element {
  // 'latest' makes the main process resolve the newest tag and re-pick the asset for it.
  const target = useMemo(
    () => (latest ? { ...task, install_version: 'latest' } : task),
    [task, latest]
  )
  const [plan, setPlan] = useState<InstallPlan>()
  const [error, setError] = useState<string>()
  const [running, setRunning] = useState(false)
  const [stage, setStage] = useState('')
  const [percent, setPercent] = useState<number>()
  const [lines, setLines] = useState<string[]>([])
  const [result, setResult] = useState<InstallResult>()
  const [saveError, setSaveError] = useState<string>()
  const viewport = useRef<HTMLDivElement>(null)

  useEffect(() => {
    window.api.install
      .plan(target)
      .then(setPlan)
      .catch((err) => setError(ipcError(err)))
    return window.api.install.onProgress((p) => {
      if (p.task !== target.name) return
      if (p.stage) {
        setStage(p.stage)
        setPercent(undefined)
      }
      if (p.percent !== undefined) setPercent(p.percent)
      if (p.line !== undefined) setLines((cur) => [...cur.slice(-500), p.line!])
    })
  }, [target])

  useEffect(() => {
    viewport.current?.scrollTo({ top: viewport.current.scrollHeight })
  }, [lines])

  const start = async (): Promise<void> => {
    if (!plan) return
    setRunning(true)
    const res = await window.api.install.run(target, plan)
    if (res.ok && latest && task.github) {
      // Pin the list to what was actually installed, so the next plain Install repeats it.
      try {
        await window.api.tasks.update(task.name, {
          ...task,
          install_version: plan.version,
          github: { ...task.github, asset: plan.fileName, asset_type: plan.type }
        })
      } catch (err) {
        setSaveError(`Installed, but saving the new version failed: ${ipcError(err)}`)
      }
    }
    setResult(res)
    setRunning(false)
  }

  const bump = latest && plan && plan.version !== task.install_version

  return (
    <Modal
      opened
      size="lg"
      title={`Install ${latest ? 'latest ' : ''}${task.name}`}
      onClose={() => !running && onClose(!!result?.ok)}
      closeOnClickOutside={!running}
      withCloseButton={!running}
    >
      <Stack>
        {!plan && !error && (
          <Group>
            <Loader size="sm" />
            <Text size="sm">{t('Resolving download...')}</Text>
          </Group>
        )}
        {error && <Alert color="red">{error}</Alert>}

        {plan && (
          <>
            <Text size="sm">
              {t('Version')} <b>{plan.version}</b>, file <Code>{plan.fileName}</Code> ({plan.type})
            </Text>
            {bump && (
              <Text size="sm" c="orange">
                Package list will be updated: {task.install_version} → {plan.version}
              </Text>
            )}
            {latest && !bump && (
              <Text size="sm" c="dimmed">
                {task.install_version} is already the latest release.
              </Text>
            )}
            <List size="sm" spacing={2}>
              {plan.steps.map((s) => (
                <List.Item key={s}>
                  <Code>{s}</Code>
                </List.Item>
              ))}
            </List>
          </>
        )}

        {(running || result) && (
          <>
            <Text size="sm" fw={600}>
              {stage}
            </Text>
            {running && <Progress value={(percent ?? 1) * 100} animated={percent === undefined} />}
          </>
        )}
        {lines.length > 0 && (
          <ScrollArea h={180} viewportRef={viewport}>
            <Code block>{lines.join('\n')}</Code>
          </ScrollArea>
        )}
        {result && (
          <Alert color={result.ok ? 'green' : 'red'}>
            {result.ok ? `Installed: ${result.installedVersion}` : result.message}
          </Alert>
        )}
        {saveError && <Alert color="orange">{saveError}</Alert>}

        <Group justify="flex-end">
          {result || error ? (
            <Button onClick={() => onClose(!!result?.ok)}>{t('Close')}</Button>
          ) : (
            <>
              <Button variant="default" disabled={running} onClick={() => onClose(false)}>
                {t('Cancel')}
              </Button>
              <Button disabled={!plan} loading={running} onClick={start}>
                {t('Install')}
              </Button>
            </>
          )}
        </Group>
      </Stack>
    </Modal>
  )
}
