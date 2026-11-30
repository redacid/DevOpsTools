import { app, BrowserWindow, Menu, nativeImage, Notification, Tray } from 'electron'
import icon from '../../resources/icon.png?asset'
import { hasUpdate } from '../shared/versions'
import { getLatestTag } from './github'
import { logger } from './logger'
import { getSettings } from './settings'
import { getTasks } from './tasks'
import { getInstalledVersion } from './version'

const FIRST_CHECK_MS = 30_000
const INTERVAL_MS = 2 * 60 * 60 * 1000

let tray: Tray | undefined
let quitting = false
let outdated: string[] = []
/** Names already announced, so the same updates don't notify again every 2 hours. */
const announced = new Set<string>()

const window = (): BrowserWindow | undefined => BrowserWindow.getAllWindows()[0]

/** Brings the window back (from the tray or behind others) and optionally opens a page. */
export function showWindow(page?: string, channel = 'nav:open'): void {
  const w = window()
  if (!w) return
  if (w.isMinimized()) w.restore()
  w.show()
  w.focus()
  if (page !== undefined && (page || channel !== 'nav:open')) w.webContents.send(channel, page)
}

/** Enabled GitHub packages whose installed version is older than the latest release. */
export async function checkPackageUpdates(): Promise<string[]> {
  const tasks = getTasks().filter(
    (t) => t.enabled && t.install_type === 'github' && t.github?.api_url
  )
  const results = await Promise.all(
    tasks.map(async (t) => {
      try {
        const [installed, latest] = await Promise.all([
          getInstalledVersion(t),
          getLatestTag(t.github!.api_url)
        ])
        return hasUpdate(t, installed, latest) ? t.name : undefined
      } catch {
        return undefined // rate limit or network: logged by the GitHub client
      }
    })
  )
  outdated = results.filter((n): n is string => !!n).sort()
  window()?.webContents.send('packages:updates', outdated.length)
  refreshMenu()
  return outdated
}

export const packageUpdateCount = (): number => outdated.length

function notify(): void {
  const fresh = outdated.filter((n) => !announced.has(n))
  if (!fresh.length || getSettings().settings.notify_package_updates === false) return
  fresh.forEach((n) => announced.add(n))
  if (!Notification.isSupported()) return
  const n = new Notification({
    title: `${outdated.length} package update${outdated.length === 1 ? '' : 's'} available`,
    body: fresh.slice(0, 6).join(', ') + (fresh.length > 6 ? ` and ${fresh.length - 6} more` : ''),
    icon
  })
  n.on('click', () => showWindow('packages'))
  n.show()
}

function refreshMenu(): void {
  if (!tray) return
  const n = outdated.length
  tray.setToolTip(n ? `DevOpsTools · ${n} package update${n === 1 ? '' : 's'}` : 'DevOpsTools')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open DevOpsTools', click: () => showWindow() },
      {
        label: n ? `Packages · ${n} update${n === 1 ? '' : 's'}` : 'Packages',
        click: () => showWindow('packages')
      },
      { label: 'Check package updates now', click: () => void tick(true) },
      { type: 'separator' },
      { label: 'Quit', click: () => quit() }
    ])
  )
}

async function tick(force = false): Promise<void> {
  try {
    await checkPackageUpdates()
    if (force) announced.clear()
    notify()
  } catch (err) {
    logger.w('tray', 'Package update check failed', err)
  }
}

export function quit(): void {
  quitting = true
  app.quit()
}

/**
 * Tray icon with a menu, package update checks 30 s after start and every 2 hours with a desktop
 * notification for new ones, and (if enabled in Settings) closing the window hides it to the tray.
 */
export function setupTray(win: BrowserWindow): void {
  try {
    tray = new Tray(nativeImage.createFromPath(icon).resize({ width: 22, height: 22 }))
    tray.on('click', () => showWindow())
    refreshMenu()
  } catch (err) {
    // Some desktops have no tray (GNOME without the AppIndicator extension).
    logger.w('tray', 'No system tray available', err)
  }
  win.on('close', (e) => {
    if (!quitting && tray && getSettings().settings.tray_on_close) {
      e.preventDefault()
      win.hide()
    }
  })
  app.on('before-quit', () => (quitting = true))
  setTimeout(() => void tick(), FIRST_CHECK_MS)
  setInterval(() => void tick(), INTERVAL_MS)
}
