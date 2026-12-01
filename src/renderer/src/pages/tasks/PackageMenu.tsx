import { useEffect, useState } from 'react'
import { t } from '../../i18n'
import { ActionIcon, Alert, Button, Code, Group, Menu, Modal, Stack, Text } from '@mantine/core'
import {
  IconArrowBackUp,
  IconDots,
  IconEdit,
  IconHistory,
  IconPackageOff,
  IconTrash
} from '@tabler/icons-react'
import type { InstallRecord, InstallResult, Task } from '../../../../shared/types'
import { ipcError } from '../../ipcError'
import { dateTime } from '../../time'

type Action = { kind: 'uninstall' } | { kind: 'rollback'; version: string }

const when = (t: number): string => dateTime(t, { seconds: false })

/** Confirms, runs and reports one uninstall or rollback. */
function ActionModal(props: {
  task: Task
  action: Action
  onClose: (changed: boolean) => void
}): React.JSX.Element {
  const { task, action } = props
  const [stage, setStage] = useState('')
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<InstallResult>()

  useEffect(
    () =>
      window.api.install.onProgress((p) => p.task === task.name && p.stage && setStage(p.stage)),
    [task.name]
  )

  const run = async (): Promise<void> => {
    setRunning(true)
    try {
      const res =
        action.kind === 'uninstall'
          ? await window.api.install.uninstall(task)
          : await window.api.install.rollback(task, action.version)
      // A rollback pins the list to that version, so a plain Install repeats it.
      if (res.ok && action.kind === 'rollback') {
        await window.api.tasks.update(task.name, { ...task, install_version: action.version })
      }
      setResult(res)
    } catch (err) {
      setResult({ ok: false, message: ipcError(err) })
    } finally {
      setRunning(false)
    }
  }

  const title =
    action.kind === 'uninstall'
      ? `Uninstall ${task.name}`
      : `Roll back ${task.name} to ${action.version}`
  return (
    <Modal opened title={title} onClose={() => !running && props.onClose(!!result?.ok)}>
      <Stack>
        {!result && (
          <Text size="sm">
            {action.kind === 'uninstall'
              ? 'Removes the installed package or binary from the system (may ask for your sudo password). The entry stays in the list.'
              : `Reinstalls the kept ${action.version} files and sets the list to that version.`}
          </Text>
        )}
        {running && <Text size="sm">{stage || 'Starting…'}</Text>}
        {result && (
          <Alert color={result.ok ? 'green' : 'red'} p="xs">
            {result.message}
          </Alert>
        )}
        <Group justify="flex-end">
          {result ? (
            <Button onClick={() => props.onClose(result.ok)}>{t('Close')}</Button>
          ) : (
            <>
              <Button variant="default" disabled={running} onClick={() => props.onClose(false)}>
                {t('Cancel')}
              </Button>
              <Button
                color={action.kind === 'uninstall' ? 'red' : undefined}
                loading={running}
                onClick={run}
              >
                {action.kind === 'uninstall' ? 'Uninstall' : 'Roll back'}
              </Button>
            </>
          )}
        </Group>
      </Stack>
    </Modal>
  )
}

/** Row menu: edit, roll back to a kept version, uninstall, delete from the list. */
export default function PackageMenu(props: {
  task: Task
  installed?: string
  onEdit: () => void
  onDelete: () => void
  onChanged: () => void
}): React.JSX.Element {
  const { task } = props
  const [history, setHistory] = useState<InstallRecord[]>()
  const [action, setAction] = useState<Action>()
  const canUninstall = !!props.installed && !/^(Not installed|Check)/.test(props.installed)

  return (
    <>
      <Menu
        position="bottom-end"
        withinPortal
        onOpen={() => window.api.tasks.history(task.name).then((h) => setHistory(h.records))}
      >
        <Menu.Target>
          <ActionIcon variant="subtle" color="gray" aria-label={t('More')}>
            <IconDots size={18} />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item leftSection={<IconEdit size={16} />} onClick={props.onEdit}>
            {t('Edit')}
          </Menu.Item>
          <Menu.Label>
            <Group gap={4}>
              <IconHistory size={12} /> {t('Roll back to')}
            </Group>
          </Menu.Label>
          {history === undefined ? (
            <Menu.Item disabled>{t('Loading…')}</Menu.Item>
          ) : history.length === 0 ? (
            <Menu.Item disabled>{t('No kept versions yet')}</Menu.Item>
          ) : (
            history.map((r) => (
              <Menu.Item
                key={r.version}
                leftSection={<IconArrowBackUp size={16} />}
                onClick={() => setAction({ kind: 'rollback', version: r.version })}
              >
                <Code>{r.version}</Code>{' '}
                <Text span size="xs" c="dimmed">
                  {when(r.at)}
                </Text>
              </Menu.Item>
            ))
          )}
          <Menu.Divider />
          <Menu.Item
            color="orange"
            leftSection={<IconPackageOff size={16} />}
            disabled={!canUninstall}
            onClick={() => setAction({ kind: 'uninstall' })}
          >
            {t('Uninstall from system')}
          </Menu.Item>
          <Menu.Item color="red" leftSection={<IconTrash size={16} />} onClick={props.onDelete}>
            {t('Delete from list')}
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
      {action && (
        <ActionModal
          task={task}
          action={action}
          onClose={(changed) => {
            setAction(undefined)
            if (changed) props.onChanged()
          }}
        />
      )}
    </>
  )
}
