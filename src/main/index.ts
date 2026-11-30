import { app, globalShortcut, shell, BrowserWindow } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { registerIpc } from './ipc'
import { logger, setLogLevel } from './logger'
import { registerHotkey } from './hotkey'
import { startUpdateChecks } from './selfupdate'
import { setupTray, showWindow } from './tray'
import { loadSettings } from './settings'
import { loadTasks } from './tasks'

function createWindow(): BrowserWindow {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 864,
    show: false,
    autoHideMenuBar: true,
    title: `DevOpsTools ${app.getVersion()} (${__APP_COMMIT__})`,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow.show())
  // Keep the version in the title instead of the page's <title>.
  mainWindow.on('page-title-updated', (e) => e.preventDefault())

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
  return mainWindow
}

// `devopstools --version` prints and exits without opening a window, so the Packages list can
// check this app's own installed version like any other tool.
if (process.argv.includes('--version')) {
  process.stdout.write(`${app.getVersion()}\n`)
  app.exit(0)
}

// One instance: a second launch (e.g. from the menu while hidden in the tray) shows the first.
if (!process.argv.includes('--version') && !app.requestSingleInstanceLock()) {
  app.exit(0)
} else {
  app.on('second-instance', () => showWindow())
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('ua.in.ios.devopstools')
  app.on('browser-window-created', (_, window) => optimizer.watchWindowShortcuts(window))

  const settings = loadSettings()
  setLogLevel(settings.settings.log_level)
  logger.i('app', `DevOpsTools ${app.getVersion()} (${__APP_COMMIT__}) started`)
  loadTasks()

  registerIpc()
  setupTray(createWindow())
  registerHotkey()
  startUpdateChecks()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('will-quit', () => globalShortcut.unregisterAll())

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
