import { BrowserWindow } from 'electron'
import type { LogEntry, LogLevel } from '../shared/types'

const ORDER: Record<LogLevel, number> = { DEBUG: 0, INFO: 1, WARNING: 2, ERROR: 3 }
const MAX_ENTRIES = 5000

const entries: LogEntry[] = []
let minLevel: LogLevel = 'INFO'

export function setLogLevel(level: string): void {
  minLevel = level === 'DEV' ? 'DEBUG' : level in ORDER ? (level as LogLevel) : 'INFO'
}

function log(level: LogLevel, tag: string, message: string, err?: unknown): void {
  if (ORDER[level] < ORDER[minLevel]) return
  const entry: LogEntry = {
    time: Date.now(),
    level,
    tag,
    message,
    error:
      err === undefined
        ? undefined
        : err instanceof Error
          ? (err.stack ?? err.message)
          : String(err)
  }
  entries.push(entry)
  if (entries.length > MAX_ENTRIES) entries.shift()
  console.log(`[${level}] ${tag}: ${message}`, entry.error ?? '')
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send('log:entry', entry)
}

export const logger = {
  d: (tag: string, msg: string, err?: unknown) => log('DEBUG', tag, msg, err),
  i: (tag: string, msg: string, err?: unknown) => log('INFO', tag, msg, err),
  w: (tag: string, msg: string, err?: unknown) => log('WARNING', tag, msg, err),
  e: (tag: string, msg: string, err?: unknown) => log('ERROR', tag, msg, err),
  getAll: (): LogEntry[] => [...entries],
  clear: (): void => {
    entries.length = 0
  }
}
