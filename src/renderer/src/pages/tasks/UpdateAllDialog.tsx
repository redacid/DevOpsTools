import { useEffect, useState } from 'react'
import { t } from '../../i18n'
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Group,
  Loader,
  Modal,
  Progress,
  Stack,
  Table,
  Text
} from '@mantine/core'
import type { Task } from '../../../../shared/types'
import { ipcError } from '../../ipcError'

type Status = { state: 'pending' | 'running' | 'ok' | 'failed' | 'skipped'; message?: string }

interface Props {
  tasks: { task: Task; installed: string; latest: string }[]
  onClose: (changed: boolean) => void
}

const STATE_COLOR: Record<Status['state'], string> = {
  pending: 'gray',
  running: 'blue',
  ok: 'green',
  failed: 'red',
  skipped: 'gray'
}

/**
 * Installs the latest release of several packages one after another and pins each one in the
 * list, like "Install latest" does for a single package. A failure doesn't stop the rest.
 */
export default function UpdateAllDialog({ tasks, onClose }: Props): React.JSX.Element {
  const [selected, setSelected] = useState(() => tasks.map((t) => t.task.name))
  const [status, setStatus] = useState<Record<string, Status>>({})
  const [stage, setStage] = useState('')
  const [percent, setPercent] = useState<number>()
  const [running, setRunning] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(
    () =>
      window.api.install.onProgress((p) => {
        if (p.stage) {
          setStage(`${p.task}: ${p.stage}`)
          setPercent(undefined)
        }
        if (p.percent !== undefined) setPercent(p.percent)
      }),
    []
  )

  const set = (name: string, s: Status): void => setStatus((cur) => ({ ...cur, [name]: s }))

  const run = async (): Promise<void> => {
    setRunning(true)
    for (const { task } of tasks) {
      if (!selected.includes(task.name)) {
        set(task.name, { state: 'skipped' })
        continue
      }
      set(task.name, { state: 'running' })
      try {
        const target = { ...task, install_version: 'latest' }
        const plan = await window.api.install.plan(target)
        const res = await window.api.install.run(target, plan)
        if (res.ok && task.github) {
          await window.api.tasks.update(task.name, {
            ...task,
            install_version: plan.version,
            github: { ...task.github, asset: plan.fileName, asset_type: plan.type }
          })
        }
        set(task.name, {
          state: res.ok ? 'ok' : 'failed',
          message: res.ok ? plan.version : res.message
        })
      } catch (err) {
        set(task.name, { state: 'failed', message: ipcError(err) })
      }
    }
    setRunning(false)
    setDone(true)
    setStage('')
  }

  const okCount = Object.values(status).filter((s) => s.state === 'ok').length
  const failCount = Object.values(status).filter((s) => s.state === 'failed').length

  return (
    <Modal
      opened
      size="lg"
      title={`Update ${tasks.length} package${tasks.length === 1 ? '' : 's'}`}
      onClose={() => !running && onClose(okCount > 0)}
      closeOnClickOutside={!running}
      withCloseButton={!running}
    >
      <Stack>
        <Table verticalSpacing={4}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th w={36}>
                <Checkbox
                  disabled={running || done}
                  checked={selected.length === tasks.length}
                  indeterminate={selected.length > 0 && selected.length < tasks.length}
                  onChange={(e) =>
                    setSelected(e.currentTarget.checked ? tasks.map((t) => t.task.name) : [])
                  }
                />
              </Table.Th>
              <Table.Th>{t('Package')}</Table.Th>
              <Table.Th>{t('Installed')}</Table.Th>
              <Table.Th>{t('Latest')}</Table.Th>
              <Table.Th w={110}>{t('Status')}</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {tasks.map(({ task, installed, latest }) => {
              const s = status[task.name]
              return (
                <Table.Tr key={task.name}>
                  <Table.Td>
                    <Checkbox
                      disabled={running || done}
                      checked={selected.includes(task.name)}
                      onChange={(e) => {
                        const on = e.currentTarget.checked
                        setSelected((cur) =>
                          on ? [...cur, task.name] : cur.filter((n) => n !== task.name)
                        )
                      }}
                    />
                  </Table.Td>
                  <Table.Td fw={600}>{task.name}</Table.Td>
                  <Table.Td>
                    <Text size="sm" truncate>
                      {installed}
                    </Text>
                  </Table.Td>
                  <Table.Td>{latest}</Table.Td>
                  <Table.Td>
                    {s?.state === 'running' ? (
                      <Loader size="xs" />
                    ) : s ? (
                      <Badge
                        color={STATE_COLOR[s.state]}
                        variant="light"
                        title={s.message}
                        style={{ cursor: s.message ? 'help' : undefined }}
                      >
                        {s.state}
                      </Badge>
                    ) : null}
                  </Table.Td>
                </Table.Tr>
              )
            })}
          </Table.Tbody>
        </Table>

        {running && (
          <>
            <Text size="sm">{stage}</Text>
            <Progress value={(percent ?? 1) * 100} animated={percent === undefined} />
          </>
        )}

        {done && (
          <Alert color={failCount ? 'orange' : 'green'} p="xs">
            Updated {okCount}
            {failCount > 0 &&
              `, failed ${failCount} (hover a status for the reason; details in Logs)`}
            .
          </Alert>
        )}

        <Group justify="flex-end">
          {done ? (
            <Button onClick={() => onClose(okCount > 0)}>{t('Close')}</Button>
          ) : (
            <>
              <Button variant="default" disabled={running} onClick={() => onClose(false)}>
                {t('Cancel')}
              </Button>
              <Button loading={running} disabled={!selected.length} onClick={run}>
                Update {selected.length}
              </Button>
            </>
          )}
        </Group>
      </Stack>
    </Modal>
  )
}
