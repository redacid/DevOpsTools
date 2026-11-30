import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'fs'
import { basename, join } from 'path'
import type { AssetType, InstallRecord } from '../shared/types'
import { logger } from './logger'
import { CONFIG_DIR } from './settings'

/** ~/.devopstools/history/<package>/<version>/{record.json, <artifact>} */
export const HISTORY_DIR = join(CONFIG_DIR, 'history')
const KEEP = 3

const safe = (s: string): string => s.replace(/[^\w.+-]/g, '_')

/**
 * Keeps what was installed (the deb/rpm file, or the binary placed in install_path) so the
 * package can be rolled back or uninstalled later. Older versions beyond the last 3 are pruned.
 */
export function recordInstall(
  name: string,
  version: string,
  type: AssetType,
  artifact: string,
  extra: { target?: string; packageName?: string }
): void {
  try {
    const dir = join(HISTORY_DIR, safe(name), safe(version))
    rmSync(dir, { recursive: true, force: true })
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    const file = basename(artifact)
    copyFileSync(artifact, join(dir, file))
    const record: InstallRecord = { name, version, type, file, at: Date.now(), ...extra }
    writeFileSync(join(dir, 'record.json'), JSON.stringify(record, null, 2))
    prune(name)
  } catch (err) {
    // Rollback is a convenience; a failure here must not fail the install itself.
    logger.w('history', `Could not keep ${name} ${version} for rollback`, err)
  }
}

function prune(name: string): void {
  for (const r of listInstalls(name).slice(KEEP)) {
    rmSync(join(HISTORY_DIR, safe(name), safe(r.version)), { recursive: true, force: true })
  }
}

/** Saved installs of a package, newest first. */
export function listInstalls(name: string): InstallRecord[] {
  const dir = join(HISTORY_DIR, safe(name))
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .map((v) => {
      try {
        return JSON.parse(readFileSync(join(dir, v, 'record.json'), 'utf8')) as InstallRecord
      } catch {
        return undefined
      }
    })
    .filter((r): r is InstallRecord => !!r)
    .sort((a, b) => b.at - a.at)
}

export const artifactPath = (r: InstallRecord): string =>
  join(HISTORY_DIR, safe(r.name), safe(r.version), r.file)

export function historySize(name: string): number {
  return listInstalls(name).reduce((n, r) => {
    try {
      return n + statSync(artifactPath(r)).size
    } catch {
      return n
    }
  }, 0)
}

export function forgetInstalls(name: string): void {
  rmSync(join(HISTORY_DIR, safe(name)), { recursive: true, force: true })
}
