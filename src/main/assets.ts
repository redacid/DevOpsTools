import type { AssetType, ReleaseAsset, Task } from '../shared/types'
import { getReleaseByTag, type GithubRelease } from './github'
import { getSettings } from './settings'
import { systemInfo } from './sysinfo'

const DOWNLOADABLE = /\/download\/|\.(deb|rpm|tar\.gz|zip)$/

/** Some projects put download links in release notes instead of assets. */
export function parseLinksFromReleaseNotes(body: string): { name: string; url: string }[] {
  const found = new Map<string, string>()
  for (const [, text, url] of body.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)) {
    if (DOWNLOADABLE.test(url)) found.set(text, url)
  }
  // Bare URLs, skipping those already found as the target of a markdown link.
  const linked = new Set(found.values())
  for (const [url] of body.matchAll(/https?:\/\/[^\s)]+/g)) {
    const file = url.split('/').pop()
    if (file && DOWNLOADABLE.test(url) && !found.has(file) && !linked.has(url)) {
      found.set(file, url)
    }
  }
  return [...found].map(([name, url]) => ({ name, url }))
}

export function getFileType(filename: string): AssetType {
  if (filename.endsWith('.deb')) return 'deb_based'
  if (filename.endsWith('.rpm')) return 'rpm_based'
  if (/\.(tar\.gz|tgz|tar|gz|zip|xz|bz2)$/.test(filename)) return 'package'
  return 'binary'
}

/** Glob patterns per asset type for this OS/arch, each prefixed with `*<task name>`. */
function installPatterns(taskName: string): [AssetType, string[]][] {
  const sys = systemInfo()
  const byType = getSettings().settings.application_patterns.os[sys.osFamily]?.arch[sys.arch] ?? {}
  return Object.entries(byType)
    .filter(([type]) => (type === 'deb_based' ? sys.supportsDeb : true))
    .filter(([type]) => (type === 'rpm_based' ? sys.supportsRpm : true))
    .map(([type, globs]) => [type as AssetType, globs.map((g) => `*${taskName}${g}`)])
}

const globToRegex = (glob: string): RegExp =>
  new RegExp('^' + glob.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i')

const TYPE_SCORE: Record<AssetType, number> = {
  deb_based: 400,
  rpm_based: 300,
  package: 200,
  binary: 100
}

/**
 * Keeps only assets matching this system's patterns, best first.
 * Native packages win over archives over raw binaries; the task's saved asset_type gets a bonus
 * so a user's previous explicit choice survives version changes.
 */
export function rankAssets(
  task: Task,
  assets: { name: string; url: string; sha256?: string }[]
): ReleaseAsset[] {
  const patterns = installPatterns(task.name).map(
    ([type, globs]) => [type, globs.map(globToRegex)] as const
  )
  const ranked: ReleaseAsset[] = []
  for (const asset of assets) {
    let best: ReleaseAsset | undefined
    for (const [type, regexes] of patterns) {
      if (!regexes.some((r) => r.test(asset.name))) continue
      const score = TYPE_SCORE[type] + (type === task.github?.asset_type ? 1000 : 0)
      if (!best || score > best.score) best = { ...asset, type, score }
    }
    if (best) ranked.push(best)
  }
  return ranked.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
}

export function releaseAssets(
  task: Task,
  release: GithubRelease
): { name: string; url: string; sha256?: string }[] {
  if (task.github?.parse_release_notes && release.body) {
    return parseLinksFromReleaseNotes(release.body)
  }
  return (release.assets ?? []).map((a) => ({
    name: a.name,
    url: a.browser_download_url,
    sha256: a.digest?.startsWith('sha256:') ? a.digest.slice(7) : undefined
  }))
}

export async function getInstallableAssets(task: Task, tag: string): Promise<ReleaseAsset[]> {
  if (!task.github?.api_url) return []
  const release = await getReleaseByTag(task.github.api_url, tag)
  return rankAssets(task, releaseAssets(task, release))
}
