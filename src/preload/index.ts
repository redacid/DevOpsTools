import { contextBridge, ipcRenderer } from 'electron'
import type {
  LoadStrategy,
  LogEntry,
  ReleaseAsset,
  Settings,
  SystemInfo,
  Task
} from '../shared/types'

const api = {
  tasks: {
    list: (): Promise<Task[]> => ipcRenderer.invoke('tasks:list'),
    add: (t: Task): Promise<void> => ipcRenderer.invoke('tasks:add', t),
    update: (name: string, t: Task): Promise<void> => ipcRenderer.invoke('tasks:update', name, t),
    remove: (name: string): Promise<void> => ipcRenderer.invoke('tasks:remove', name),
    download: (s: LoadStrategy): Promise<number> => ipcRenderer.invoke('tasks:download', s),
    installedVersion: (t: Task): Promise<string> => ipcRenderer.invoke('tasks:installedVersion', t)
  },
  github: {
    apiUrl: (url: string): Promise<string> => ipcRenderer.invoke('github:apiUrl', url),
    latestTag: (apiUrl: string): Promise<string> => ipcRenderer.invoke('github:latestTag', apiUrl),
    tags: (apiUrl: string): Promise<string[]> => ipcRenderer.invoke('github:tags', apiUrl),
    assets: (t: Task, tag: string): Promise<ReleaseAsset[]> =>
      ipcRenderer.invoke('github:assets', t, tag)
  },
  settings: {
    get: (): Promise<Settings> => ipcRenderer.invoke('settings:get'),
    save: (s: Settings): Promise<void> => ipcRenderer.invoke('settings:save', s)
  },
  sys: {
    info: (): Promise<SystemInfo> => ipcRenderer.invoke('sys:info')
  },
  logs: {
    get: (): Promise<LogEntry[]> => ipcRenderer.invoke('logs:get'),
    clear: (): Promise<void> => ipcRenderer.invoke('logs:clear'),
    /** Subscribe to new log entries; returns unsubscribe. */
    onEntry: (cb: (e: LogEntry) => void): (() => void) => {
      const listener = (_: unknown, entry: LogEntry): void => cb(entry)
      ipcRenderer.on('log:entry', listener)
      return () => ipcRenderer.removeListener('log:entry', listener)
    }
  }
}

export type Api = typeof api

contextBridge.exposeInMainWorld('api', api)
