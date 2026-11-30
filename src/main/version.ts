import { execFile } from 'child_process'
import { promisify } from 'util'
import type { Task } from '../shared/types'
import { logger } from './logger'
import { commandExists } from './sysinfo'

const run = promisify(execFile)

const SEMVER = String.raw`(\d+\.\d+\.\d+(?:-\w+(?:\.\d+)?)?)`

/** Pulls a version out of `<bin> --version` output; falls back to the first line (max 50 chars). */
export function extractVersion(output: string, pattern?: string): string {
  if (pattern) {
    try {
      const m = output.match(new RegExp(pattern))
      if (m?.[1]) return m[1]
    } catch (err) {
      logger.w('version', `Bad version_pattern ${pattern}`, err)
    }
  }
  const trimmed = output.trim()
  // Output is already a bare version ("1.2.3", "v1.2.3-rc.1"): keep as is.
  if (new RegExp(`^v?${SEMVER}-?\\w*$`).test(trimmed)) return trimmed
  const m = output.match(new RegExp(`(v?)${SEMVER}`))
  if (m) return m[1] + m[2]
  const first = trimmed.split('\n')[0] ?? ''
  return first.length > 50 ? first.slice(0, 47) + '...' : first
}

/**
 * Installed version via `<binary_name> <version_cmd>`, run without a shell.
 * Returns status strings the UI colours on: "Not installed", "Check disabled", "Check error: …".
 */
export async function getInstalledVersion(task: Task): Promise<string> {
  if (task.disable_version_check) return 'Check disabled'
  const bin = task.binary_name || task.name
  if (!commandExists(bin)) return 'Not installed'
  const args = (task.version_cmd || '--version').trim().split(/\s+/)
  try {
    const { stdout, stderr } = await run(bin, args, { timeout: 10_000 })
    return extractVersion(stdout || stderr, task.version_pattern)
  } catch (err) {
    // Some tools print the version and exit non-zero; use their output if any.
    const e = err as { stdout?: string; stderr?: string; message: string }
    const out = e.stdout || e.stderr
    if (out) return extractVersion(out, task.version_pattern)
    logger.w('version', `${bin} ${args.join(' ')} failed`, err)
    return `Check error: ${e.message}`
  }
}
