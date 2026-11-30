import type { Task } from './types'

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
