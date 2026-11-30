import { ipcMain } from 'electron'
import type { LoadStrategy, Settings, Task } from '../shared/types'
import { getInstallableAssets } from './assets'
import { getLatestTag, getReleases, toApiUrl } from './github'
import { logger, setLogLevel } from './logger'
import { getSettings, saveSettings } from './settings'
import { getSystemInfo } from './sysinfo'
import { addTask, downloadTasks, getTasks, removeTask, updateTask } from './tasks'
import { getInstalledVersion } from './version'

export function registerIpc(): void {
  ipcMain.handle('settings:get', () => getSettings())
  ipcMain.handle('settings:save', (_e, next: Settings) => {
    saveSettings(next)
    setLogLevel(next.settings.log_level)
    logger.i('settings', 'Settings saved')
  })
  ipcMain.handle('sys:info', () => getSystemInfo())
  ipcMain.handle('logs:get', () => logger.getAll())
  ipcMain.handle('logs:clear', () => logger.clear())

  ipcMain.handle('tasks:list', () => getTasks())
  ipcMain.handle('tasks:add', (_e, task: Task) => addTask(task))
  ipcMain.handle('tasks:update', (_e, name: string, task: Task) => updateTask(name, task))
  ipcMain.handle('tasks:remove', (_e, name: string) => removeTask(name))
  ipcMain.handle('tasks:download', (_e, strategy: LoadStrategy) => downloadTasks(strategy))
  ipcMain.handle('tasks:installedVersion', (_e, task: Task) => getInstalledVersion(task))

  ipcMain.handle('github:apiUrl', (_e, url: string) => toApiUrl(url))
  ipcMain.handle('github:latestTag', (_e, apiUrl: string) => getLatestTag(apiUrl))
  ipcMain.handle('github:tags', async (_e, apiUrl: string) =>
    (await getReleases(apiUrl)).map((r) => r.tag_name)
  )
  ipcMain.handle('github:assets', (_e, task: Task, tag: string) => getInstallableAssets(task, tag))
}
