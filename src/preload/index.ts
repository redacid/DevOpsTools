import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type {
  CertInfo,
  DiagEvent,
  DnsAnswer,
  DnsType,
  HttpRequestSpec,
  HttpResult,
  InstallPlan,
  InstallProgress,
  InstallRecord,
  InstallResult,
  ListenSocket,
  LoadStrategy,
  LogEntry,
  NetworkInfo,
  ReleaseAsset,
  RepoSuggestion,
  Settings,
  SystemInfo,
  Task,
  TlsResult,
  UpdateInfo
} from '../shared/types'

const api = {
  tasks: {
    list: (): Promise<Task[]> => ipcRenderer.invoke('tasks:list'),
    add: (t: Task): Promise<void> => ipcRenderer.invoke('tasks:add', t),
    update: (name: string, t: Task): Promise<void> => ipcRenderer.invoke('tasks:update', name, t),
    remove: (name: string): Promise<void> => ipcRenderer.invoke('tasks:remove', name),
    download: (s: LoadStrategy): Promise<number> => ipcRenderer.invoke('tasks:download', s),
    installedVersion: (t: Task): Promise<string> => ipcRenderer.invoke('tasks:installedVersion', t),
    /** Installs kept for rollback, newest first, and their total size in bytes. */
    history: (name: string): Promise<{ records: InstallRecord[]; size: number }> =>
      ipcRenderer.invoke('tasks:history', name)
  },
  install: {
    plan: (t: Task): Promise<InstallPlan> => ipcRenderer.invoke('install:plan', t),
    run: (t: Task, plan: InstallPlan): Promise<InstallResult> =>
      ipcRenderer.invoke('install:run', t, plan),
    uninstall: (t: Task): Promise<InstallResult> => ipcRenderer.invoke('install:uninstall', t),
    rollback: (t: Task, version: string): Promise<InstallResult> =>
      ipcRenderer.invoke('install:rollback', t, version),
    onProgress: (cb: (p: InstallProgress) => void): (() => void) => {
      const listener = (_: unknown, p: InstallProgress): void => cb(p)
      ipcRenderer.on('install:progress', listener)
      return () => ipcRenderer.removeListener('install:progress', listener)
    }
  },
  sudo: {
    onPrompt: (cb: (req: { id: number; retry: boolean }) => void): (() => void) => {
      const listener = (_: unknown, req: { id: number; retry: boolean }): void => cb(req)
      ipcRenderer.on('sudo:prompt', listener)
      return () => ipcRenderer.removeListener('sudo:prompt', listener)
    },
    reply: (id: number, password: string | null): Promise<void> =>
      ipcRenderer.invoke('sudo:reply', id, password)
  },
  whois: (q: string): Promise<{ server: string; response: string }[]> =>
    ipcRenderer.invoke('whois:lookup', q),
  tls: {
    inspect: (host: string, port: number, servername?: string): Promise<TlsResult> =>
      ipcRenderer.invoke('tls:inspect', host, port, servername),
    parsePem: (text: string): Promise<CertInfo[]> => ipcRenderer.invoke('tls:parsePem', text)
  },
  hash: {
    text: (text: string, key?: string): Promise<Record<string, string>> =>
      ipcRenderer.invoke('hash:text', text, key),
    file: (path: string): Promise<{ size: number; digests: Record<string, string> }> =>
      ipcRenderer.invoke('hash:file', path)
  },
  ssh: {
    generate: (
      comment: string
    ): Promise<{ publicKey: string; privateKey: string; fingerprint: string }> =>
      ipcRenderer.invoke('ssh:generate', comment)
  },
  files: {
    /** Path of a file dropped onto the page. */
    pathFor: (file: File): string => webUtils.getPathForFile(file),
    open: (): Promise<string | undefined> => ipcRenderer.invoke('dialog:openFile')
  },
  diag: {
    /** Starts ping; replies arrive through onEvent. Returns the run id. */
    ping: (host: string, count: number, intervalS: number): Promise<number> =>
      ipcRenderer.invoke('diag:ping', host, count, intervalS),
    trace: (host: string, maxHops: number): Promise<number> =>
      ipcRenderer.invoke('diag:trace', host, maxHops),
    stop: (id: number): Promise<void> => ipcRenderer.invoke('diag:stop', id),
    onEvent: (cb: (e: DiagEvent) => void): (() => void) => {
      const l = (_: unknown, e: DiagEvent): void => cb(e)
      ipcRenderer.on('diag:event', l)
      return () => ipcRenderer.removeListener('diag:event', l)
    }
  },
  http: {
    send: (spec: HttpRequestSpec): Promise<HttpResult> => ipcRenderer.invoke('http:send', spec),
    curl: (spec: HttpRequestSpec): Promise<string> => ipcRenderer.invoke('http:curl', spec)
  },
  dns: {
    lookup: (name: string, types: DnsType[], server?: string): Promise<DnsAnswer[]> =>
      ipcRenderer.invoke('dns:lookup', name, types, server)
  },
  net: {
    /** Resolves with the TCP connect time in ms. */
    checkPort: (host: string, port: number, timeoutMs?: number): Promise<number> =>
      ipcRenderer.invoke('net:checkPort', host, port, timeoutMs)
  },
  github: {
    apiUrl: (url: string): Promise<string> => ipcRenderer.invoke('github:apiUrl', url),
    /** Package fields guessed from a repository URL and its latest release. */
    suggest: (url: string): Promise<RepoSuggestion> => ipcRenderer.invoke('github:suggest', url),
    latestTag: (apiUrl: string): Promise<string> => ipcRenderer.invoke('github:latestTag', apiUrl),
    tags: (apiUrl: string): Promise<string[]> => ipcRenderer.invoke('github:tags', apiUrl),
    assets: (t: Task, tag: string): Promise<ReleaseAsset[]> =>
      ipcRenderer.invoke('github:assets', t, tag)
  },
  packages: {
    /** Outdated package count from the main process' background check. */
    updateCount: (): Promise<number> => ipcRenderer.invoke('packages:updateCount'),
    checkUpdates: (): Promise<number> => ipcRenderer.invoke('packages:checkUpdates'),
    onUpdateCount: (cb: (n: number) => void): (() => void) => {
      const l = (_: unknown, n: number): void => cb(n)
      ipcRenderer.on('packages:updates', l)
      return () => ipcRenderer.removeListener('packages:updates', l)
    }
  },
  /** The global hotkey was pressed: open the page switcher. */
  onOpenPalette: (cb: () => void): (() => void) => {
    const l = (): void => cb()
    ipcRenderer.on('palette:open', l)
    return () => ipcRenderer.removeListener('palette:open', l)
  },
  /** Page to open, sent from the tray menu or a notification. */
  onNavigate: (cb: (page: string) => void): (() => void) => {
    const l = (_: unknown, page: string): void => cb(page)
    ipcRenderer.on('nav:open', l)
    return () => ipcRenderer.removeListener('nav:open', l)
  },
  update: {
    check: (): Promise<UpdateInfo> => ipcRenderer.invoke('update:check'),
    status: (): Promise<{ info?: UpdateInfo; installed?: string }> =>
      ipcRenderer.invoke('update:status'),
    install: (): Promise<InstallResult> => ipcRenderer.invoke('update:install'),
    restart: (): Promise<void> => ipcRenderer.invoke('update:restart'),
    /** A newer version was found (mode "notify", or "auto" when installing failed). */
    onAvailable: (cb: (info: UpdateInfo & { error?: string }) => void): (() => void) => {
      const l = (_: unknown, info: UpdateInfo & { error?: string }): void => cb(info)
      ipcRenderer.on('update:available', l)
      return () => ipcRenderer.removeListener('update:available', l)
    },
    /** Mode "auto" started installing. */
    onInstalling: (cb: (info: UpdateInfo) => void): (() => void) => {
      const l = (_: unknown, info: UpdateInfo): void => cb(info)
      ipcRenderer.on('update:installing', l)
      return () => ipcRenderer.removeListener('update:installing', l)
    },
    onInstalled: (cb: (version: string) => void): (() => void) => {
      const l = (_: unknown, v: string): void => cb(v)
      ipcRenderer.on('update:installed', l)
      return () => ipcRenderer.removeListener('update:installed', l)
    }
  },
  settings: {
    get: (): Promise<Settings> => ipcRenderer.invoke('settings:get'),
    /** Saves; hotkeyError tells when the global shortcut couldn't be registered. */
    save: (s: Settings): Promise<{ hotkeyError?: string }> => ipcRenderer.invoke('settings:save', s)
  },
  sys: {
    info: (): Promise<SystemInfo> => ipcRenderer.invoke('sys:info'),
    network: (): Promise<NetworkInfo> => ipcRenderer.invoke('sys:network'),
    /** Fills in owners of other users' sockets via `sudo ss`. */
    resolveOwners: (sockets: ListenSocket[]): Promise<ListenSocket[]> =>
      ipcRenderer.invoke('sys:resolveOwners', sockets)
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
