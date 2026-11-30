import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'
import type { Settings } from '../shared/types'
import { logger } from './logger'

export const CONFIG_DIR = join(homedir(), '.devopstools')
const SETTINGS_FILE = join(CONFIG_DIR, 'settings.json')

const DEFAULTS: Settings = {
  settings: {
    install_path: '/usr/bin',
    temp_path: '/tmp/devopstools',
    tasks_url: 'https://github.com/redacid/DevOpsTools/blob/tasks/tasks.json',
    github_token: '',
    log_level: 'INFO',
    application_patterns: {
      os: {
        linux: {
          arch: {
            amd64: {
              deb_based: ['*amd64*.deb', '*x86_64*.deb', '*Linux-64bit.deb'],
              rpm_based: ['*amd64*.rpm', '*x86_64*.rpm', '*Linux-64bit.rpm'],
              package: [
                '*linux*amd64.tar.gz',
                '*linux*x86_64.tar.gz',
                '*Linux-64bit.tar.gz',
                '*Linux_x86_64.tar.gz'
              ],
              binary: ['*linux*amd64', '*linux*x86_64', '*-linux-x64']
            },
            '386': {
              deb_based: ['*386*.deb'],
              rpm_based: ['*386*.rpm'],
              package: ['*linux*386.tar.gz'],
              binary: ['*linux*386']
            }
          }
        }
      }
    },
    package_managers: {
      apt: { update_cmd: 'update', install_cmd: 'install', remove_cmd: 'remove' },
      yum: { install_cmd: 'install', remove_cmd: 'remove' },
      dnf: { install_cmd: 'install', remove_cmd: 'remove' }
    },
    package_installers: {
      dpkg: { install_cmd: '--install', remove_cmd: '--remove' },
      rpm: { install_cmd: '--install', remove_cmd: '--erase' }
    },
    update_mode: 'notify',
    tray_on_close: false,
    notify_package_updates: true,
    global_hotkey: 'CommandOrControl+Alt+D'
  }
}

let current: Settings = structuredClone(DEFAULTS)

export function loadSettings(): Settings {
  mkdirSync(CONFIG_DIR, { recursive: true })
  try {
    current = JSON.parse(readFileSync(SETTINGS_FILE, 'utf8'))
  } catch (err) {
    // Missing file is the normal first run; anything else (corrupt JSON) is worth logging.
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      logger.e('settings', `Cannot read ${SETTINGS_FILE}, using defaults`, err)
      return (current = structuredClone(DEFAULTS))
    }
    saveSettings(structuredClone(DEFAULTS))
  }
  return current
}

export function getSettings(): Settings {
  return current
}

export function saveSettings(next: Settings): void {
  writeFileSync(SETTINGS_FILE, JSON.stringify(next, null, 2))
  current = next
}
