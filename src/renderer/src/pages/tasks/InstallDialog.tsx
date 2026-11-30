import { useEffect, useRef, useState } from 'react'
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
  onClose: (installed: boolean) => void
}

export default function InstallDialog({ task, onClose }: Props): React.JSX.Element {
  const [plan, setPlan] = useState<InstallPlan>()
  const [error, setError] = useState<string>()
  const [running, setRunning] = useState(false)
  const [stage, setStage] = useState('')
  const [percent, setPercent] = useState<number>()
  const [lines, setLines] = useState<string[]>([])
  const [result, setResult] = useState<InstallResult>()
  const viewport = useRef<HTMLDivElement>(null)

  useEffect(() => {
    window.api.install
      .plan(task)
      .then(setPlan)
      .catch((err) => setError(ipcError(err)))
    return window.api.install.onProgress((p) => {
      if (p.task !== task.name) return
      if (p.stage) {
        setStage(p.stage)
        setPercent(undefined)
      }
      if (p.percent !== undefined) setPercent(p.percent)
      if (p.line !== undefined) setLines((cur) => [...cur.slice(-500), p.line!])
    })
  }, [task])

  useEffect(() => {
    viewport.current?.scrollTo({ top: viewport.current.scrollHeight })
  }, [lines])

  const start = async (): Promise<void> => {
    if (!plan) return
    setRunning(true)
    setResult(await window.api.install.run(task, plan))
    setRunning(false)
  }

  return (
    <Modal
      opened
      size="lg"
      title={`Install ${task.name}`}
      onClose={() => !running && onClose(!!result?.ok)}
      closeOnClickOutside={!running}
      withCloseButton={!running}
    >
      <Stack>
        {!plan && !error && (
          <Group>
            <Loader size="sm" />
            <Text size="sm">Resolving download...</Text>
          </Group>
        )}
        {error && <Alert color="red">{error}</Alert>}

        {plan && (
          <>
            <Text size="sm">
              Version <b>{plan.version}</b>, file <Code>{plan.fileName}</Code> ({plan.type})
            </Text>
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

        <Group justify="flex-end">
          {result || error ? (
            <Button onClick={() => onClose(!!result?.ok)}>Close</Button>
          ) : (
            <>
              <Button variant="default" disabled={running} onClick={() => onClose(false)}>
                Cancel
              </Button>
              <Button disabled={!plan} loading={running} onClick={start}>
                Install
              </Button>
            </>
          )}
        </Group>
      </Stack>
    </Modal>
  )
}
