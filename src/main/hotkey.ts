import { globalShortcut } from 'electron'
import { logger } from './logger'
import { getSettings } from './settings'
import { showWindow } from './tray'

export const DEFAULT_HOTKEY = 'CommandOrControl+Alt+D'
let current: string | undefined

/**
 * System-wide shortcut that brings the window up with the page switcher open. Re-registered when
 * settings change; an empty value turns it off. Returns an error text when it can't be taken
 * (used by another app, or unsupported, e.g. under some Wayland compositors).
 */
export function registerHotkey(): string | undefined {
  const accel = getSettings().settings.global_hotkey ?? DEFAULT_HOTKEY
  if (accel === current) return undefined
  if (current) globalShortcut.unregister(current)
  current = undefined
  if (!accel.trim()) return undefined
  try {
    const ok = globalShortcut.register(accel, () => {
      showWindow('', 'palette:open')
    })
    if (!ok) {
      logger.w('hotkey', `${accel} is taken by another application`)
      return `${accel} is taken by another application`
    }
    current = accel
    logger.d('hotkey', `Registered ${accel}`)
    return undefined
  } catch (err) {
    logger.w('hotkey', `Invalid shortcut ${accel}`, err)
    return `Invalid shortcut ${accel}`
  }
}
