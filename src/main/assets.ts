import type { AssetType, ReleaseAsset, RepoSuggestion, Task } from '../shared/types'
import { getLatestTag, getReleaseByTag, getRepo, toApiUrl, type GithubRelease } from './github'
import { getSettings } from './settings'
import { systemInfo } from './sysinfo'

const DOWNLOADABLE = /\/download\/|\.(deb|rpm|tar\.gz|zip)$/

/**
 * Some projects put download links in release notes instead of assets. Each link is named after
 * its file, since the install patterns (e.g. `*helm*linux*amd64.tar.gz`) match file names, not
 * link text like "Linux amd64". Markdown link targets are found as plain URLs too.
 */
export function parseLinksFromReleaseNotes(body: string): { name: string; url: string }[] {
  const found = new Map<string, string>()
  for (const [url] of body.matchAll(/https?:\/\/[^\s)\]]+/g)) {
    const file = url.split('/').pop()
    if (file && DOWNLOADABLE.test(url) && !found.has(url)) found.set(url, file)
  }
  return [...found].map(([url, name]) => ({ name, url }))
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

/**
 * Fills a new package from a repository URL: name and description from the repo, and whether
 * its latest release has a file for this system as an asset or only as a link in the notes.
 */
export async function suggestFromRepo(url: string): Promise<RepoSuggestion> {
  const apiUrl = toApiUrl(url.trim())
  if (!apiUrl)
    throw new Error('Expected a GitHub repository URL like https://github.com/owner/repo')
  const repo = await getRepo(apiUrl)
  const latest = await getLatestTag(apiUrl)
  const release = await getReleaseByTag(apiUrl, latest)
  const base: Task = {
    name: repo.name.toLowerCase(),
    description: repo.description ?? '',
    binary_name: repo.name.toLowerCase(),
    install_type: 'github',
    version_cmd: '--version',
    enabled: true,
    install_version: latest,
    github: { url: repo.html_url, api_url: apiUrl, parse_release_notes: false }
  }
  for (const parseReleaseNotes of [false, true]) {
    const t = { ...base, github: { ...base.github!, parse_release_notes: parseReleaseNotes } }
    const asset = rankAssets(t, releaseAssets(t, release))[0]
    if (asset) {
      return {
        name: base.name,
        description: base.description,
        url: repo.html_url,
        apiUrl,
        latest,
        parseReleaseNotes,
        asset
      }
    }
  }
  return {
    name: base.name,
    description: base.description,
    url: repo.html_url,
    apiUrl,
    latest,
    parseReleaseNotes: false
  }
}
