import { useSyncExternalStore } from 'react'
import type { Task } from '../../shared/types'

/** Numeric version core, so "v1.2.3", "jq-1.2.3" and "1.2.3" compare equal. */
export const versionCore = (v: string): string => v.match(/\d+(?:\.\d+)+/)?.[0] ?? v.trim()

/** Installed-version strings that are status messages, not versions. */
export const isRealVersion = (v: string | undefined): v is string =>
  !!v && !['Not installed', 'Check disabled'].includes(v) && !v.startsWith('Check error')

/** An enabled GitHub package that is installed in an older version than the latest release. */
export function hasUpdate(
  t: Task,
  installed: string | undefined,
  latest: string | undefined
): boolean {
  return (
    t.enabled &&
    t.install_type === 'github' &&
    !!latest &&
    isRealVersion(installed) &&
    versionCore(installed) !== versionCore(latest)
  )
}

// Number of packages with an update, shown as a badge in the menu. undefined until checked.
let count: number | undefined
const listeners = new Set<() => void>()

export function setUpdateCount(n: number): void {
  if (n === count) return
  count = n
  listeners.forEach((l) => l())
}

export const useUpdateCount = (): number | undefined =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => count
  )

/** Background check on startup, so the badge shows before Packages is opened. */
export async function checkUpdates(): Promise<void> {
  const tasks = (await window.api.tasks.list()).filter(
    (t) => t.enabled && t.install_type === 'github' && t.github?.api_url
  )
  const results = await Promise.all(
    tasks.map(async (t) => {
      try {
        const [installed, latest] = await Promise.all([
          window.api.tasks.installedVersion(t),
          window.api.github.latestTag(t.github!.api_url)
        ])
        return hasUpdate(t, installed, latest)
      } catch {
        return false // rate limit or network: logged in main, not counted
      }
    })
  )
  setUpdateCount(results.filter(Boolean).length)
}
