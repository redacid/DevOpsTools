import { BrowserWindow, dialog, ipcMain } from 'electron'
import type {
  DnsType,
  HttpRequestSpec,
  InstallPlan,
  ListenSocket,
  LoadStrategy,
  Settings,
  Task
} from '../shared/types'
import { getInstallableAssets, suggestFromRepo } from './assets'
import { generateSshKey, hashFile, hashText } from './cryptotools'
import { lookup } from './dns'
import { registerHotkey } from './hotkey'
import { startPing, startTrace, stopDiag } from './netdiag'
import { sendHttp, toCurl } from './http'
import { getNetworkInfo, resolveAllOwners } from './netinfo'
import { answerPasswordPrompt } from './elevate'
import { historySize, listInstalls } from './history'
import { installTask, planInstall, rollbackTask, uninstallTask } from './installer'
import { getLatestTag, getReleases, toApiUrl } from './github'
import { logger, setLogLevel } from './logger'
import {
  checkForUpdate,
  installedUpdate,
  installUpdate,
  lastUpdateInfo,
  onUpdateModeChanged,
  restart
} from './selfupdate'
import { getSettings, saveSettings } from './settings'
import { checkPackageUpdates, packageUpdateCount } from './tray'
import { getSystemInfo } from './sysinfo'
import { addTask, downloadTasks, getTasks, removeTask, updateTask } from './tasks'
import { getInstalledVersion } from './version'
import { checkPort, inspectTls, parsePem } from './net'
import { whois } from './whois'

export function registerIpc(): void {
  ipcMain.handle('settings:get', () => getSettings())
  ipcMain.handle('settings:save', (_e, next: Settings) => {
    saveSettings(next)
    setLogLevel(next.settings.log_level)
    logger.i('settings', 'Settings saved')
    onUpdateModeChanged()
    return { hotkeyError: registerHotkey() }
  })
  ipcMain.handle('update:check', () => checkForUpdate())
  ipcMain.handle('update:status', () => ({ info: lastUpdateInfo(), installed: installedUpdate() }))
  ipcMain.handle('update:install', () => installUpdate())
  ipcMain.handle('update:restart', () => restart())
  ipcMain.handle('sys:info', () => getSystemInfo())
  ipcMain.handle('sys:network', () => getNetworkInfo())
  ipcMain.handle('sys:resolveOwners', (_e, sockets: ListenSocket[]) => resolveAllOwners(sockets))
  ipcMain.handle('logs:get', () => logger.getAll())
  ipcMain.handle('logs:clear', () => logger.clear())

  ipcMain.handle('tasks:list', () => getTasks())
  ipcMain.handle('tasks:add', (_e, task: Task) => addTask(task))
  ipcMain.handle('tasks:update', (_e, name: string, task: Task) => updateTask(name, task))
  ipcMain.handle('tasks:remove', (_e, name: string) => removeTask(name))
  ipcMain.handle('tasks:download', (_e, strategy: LoadStrategy) => downloadTasks(strategy))
  ipcMain.handle('tasks:installedVersion', (_e, task: Task) => getInstalledVersion(task))

  ipcMain.handle('packages:updateCount', () => packageUpdateCount())
  ipcMain.handle('packages:checkUpdates', async () => (await checkPackageUpdates()).length)
  ipcMain.handle('tasks:history', (_e, name: string) => ({
    records: listInstalls(name),
    size: historySize(name)
  }))
  ipcMain.handle('install:uninstall', (_e, task: Task) => uninstallTask(task))
  ipcMain.handle('install:rollback', (_e, task: Task, version: string) =>
    rollbackTask(task, version)
  )
  ipcMain.handle('install:plan', (_e, task: Task) => planInstall(task))
  ipcMain.handle('install:run', (_e, task: Task, plan: InstallPlan) => installTask(task, plan))
  ipcMain.handle('sudo:reply', (_e, id: number, password: string | null) =>
    answerPasswordPrompt(id, password)
  )

  ipcMain.handle('whois:lookup', (_e, q: string) => whois(q))
  ipcMain.handle('tls:inspect', (_e, host: string, port: number, servername?: string) =>
    inspectTls(host, port, servername)
  )
  ipcMain.handle('dns:lookup', (_e, name: string, types: DnsType[], server?: string) =>
    lookup(name, types, server)
  )
  ipcMain.handle('hash:text', (_e, text: string, key?: string) => hashText(text, key))
  ipcMain.handle('hash:file', (_e, path: string) => hashFile(path))
  ipcMain.handle('ssh:generate', (_e, comment: string) => generateSshKey(comment))
  ipcMain.handle('dialog:openFile', async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    const r = await (win
      ? dialog.showOpenDialog(win, { properties: ['openFile'] })
      : dialog.showOpenDialog({ properties: ['openFile'] }))
    return r.canceled ? undefined : r.filePaths[0]
  })
  ipcMain.handle('diag:ping', (_e, host: string, count: number, interval: number) =>
    startPing(host, count, interval)
  )
  ipcMain.handle('diag:trace', (_e, host: string, maxHops: number) => startTrace(host, maxHops))
  ipcMain.handle('diag:stop', (_e, id: number) => stopDiag(id))
  ipcMain.handle('http:send', (_e, spec: HttpRequestSpec) => sendHttp(spec))
  ipcMain.handle('http:curl', (_e, spec: HttpRequestSpec) => toCurl(spec))
  ipcMain.handle('tls:parsePem', (_e, text: string) => parsePem(text))
  ipcMain.handle('net:checkPort', (_e, host: string, port: number, timeoutMs?: number) =>
    checkPort(host, port, timeoutMs)
  )

  ipcMain.handle('github:suggest', (_e, url: string) => suggestFromRepo(url))
  ipcMain.handle('github:apiUrl', (_e, url: string) => toApiUrl(url))
  ipcMain.handle('github:latestTag', (_e, apiUrl: string) => getLatestTag(apiUrl))
  ipcMain.handle('github:tags', async (_e, apiUrl: string) =>
    (await getReleases(apiUrl)).map((r) => r.tag_name)
  )
  ipcMain.handle('github:assets', (_e, task: Task, tag: string) => getInstallableAssets(task, tag))
}
