import { accessSync, constants, readFileSync } from 'fs'
import os from 'os'
import { delimiter, join } from 'path'
import type { OsFamily, SystemInfo } from '../shared/types'

/** True if an executable with this name is on PATH (no subprocess). */
export function commandExists(cmd: string): boolean {
  return (process.env.PATH ?? '').split(delimiter).some((dir) => {
    try {
      accessSync(join(dir, cmd), constants.X_OK)
      return true
    } catch {
      return false
    }
  })
}

const ARCH: Record<string, string> = { x64: 'amd64', ia32: '386', arm64: 'arm64', arm: 'arm' }
const FAMILY: Record<string, OsFamily> = {
  linux: 'linux',
  win32: 'windows',
  darwin: 'macos',
  freebsd: 'unix',
  sunos: 'unix'
}
const PACKAGE_MANAGERS = ['apt', 'dnf', 'yum', 'pacman', 'zypper', 'snap', 'flatpak']

function linuxDistribution(): string {
  try {
    const text = readFileSync('/etc/os-release', 'utf8')
    return text.match(/^PRETTY_NAME="?([^"\n]*)"?/m)?.[1] ?? 'Unknown'
  } catch {
    return 'Unknown'
  }
}

let cached: SystemInfo | undefined

export function getSystemInfo(): SystemInfo {
  const family = FAMILY[process.platform] ?? 'unknown'
  const user = os.userInfo()
  const supportsDeb = commandExists('dpkg')
  cached = {
    osName: os.type(),
    osVersion: os.release(),
    arch: ARCH[process.arch] ?? 'amd64',
    osFamily: family,
    distribution: family === 'linux' ? linuxDistribution() : os.version(),
    supportsDeb,
    // Debian-family systems often ship the rpm tool, but installing .rpm there is wrong.
    supportsRpm: !supportsDeb && commandExists('rpm'),
    packageManagers: PACKAGE_MANAGERS.filter(commandExists),
    userHome: user.homedir,
    userName: user.username,
    totalMemory: os.totalmem(),
    freeMemory: os.freemem(),
    kernel: os.release(),
    uptime: os.uptime(),
    loadavg: os.loadavg(),
    cpuCount: os.cpus().length,
    cpuModel: os.cpus()[0]?.model.trim() || 'Unknown'
  }
  return cached
}

/** Static parts (OS, arch, package support) don't change at runtime; reuse the last probe. */
export function systemInfo(): SystemInfo {
  return cached ?? getSystemInfo()
}
