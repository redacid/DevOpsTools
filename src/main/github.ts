import { logger } from './logger'
import { getSettings } from './settings'

export interface GithubRelease {
  tag_name: string
  body?: string
  /** `digest` is "sha256:<hex>", provided by GitHub for assets uploaded since mid-2025. */
  assets?: { name: string; browser_download_url: string; digest?: string | null }[]
}

/** https://github.com/owner/repo[.git|/...] -> https://api.github.com/repos/owner/repo */
export function toApiUrl(githubUrl: string): string {
  const m = githubUrl.match(/^https?:\/\/github\.com\/([\w.-]+\/[\w.-]+?)(?:\.git)?(?:\/.*)?$/)
  return m ? `https://api.github.com/repos/${m[1]}` : ''
}

interface GhResponse<T> {
  data: T
  next?: string
  remaining: number
}

async function ghGet<T>(url: string): Promise<GhResponse<T>> {
  const token = getSettings().settings.github_token
  const res = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    }
  })
  const remaining = Number(res.headers.get('x-ratelimit-remaining') ?? 1)
  const reset = Number(res.headers.get('x-ratelimit-reset') ?? 0)
  logger.d(
    'github',
    `${res.status} ${url} (rate ${remaining}/${res.headers.get('x-ratelimit-limit')}, reset ${new Date(reset * 1000).toLocaleTimeString()})`
  )
  if (!res.ok) {
    const hint = remaining === 0 ? ' — rate limit exhausted, set github_token in Settings' : ''
    throw new Error(`GitHub API ${res.status} for ${url}${hint}`)
  }
  const next = res.headers.get('link')?.match(/<([^>]+)>;\s*rel="next"/)?.[1]
  return { data: (await res.json()) as T, next, remaining }
}

/** All releases, following pagination; stops early (with partial result) when the rate limit is nearly gone. */
export async function getReleases(apiUrl: string): Promise<GithubRelease[]> {
  const all: GithubRelease[] = []
  let url: string | undefined = `${apiUrl}/releases?per_page=100`
  while (url) {
    const page: GhResponse<GithubRelease[]> = await ghGet<GithubRelease[]>(url)
    all.push(...page.data)
    if (page.remaining <= 1 && page.next) {
      logger.w('github', `Rate limit nearly exhausted, returning ${all.length} releases so far`)
      break
    }
    url = page.next
  }
  return all
}

const latestCache = new Map<string, { tag: string; at: number }>()
const LATEST_TTL_MS = 10 * 60 * 1000

/** Latest release tag; cached so table refreshes don't burn the 60 req/h anonymous quota. */
export async function getLatestTag(apiUrl: string): Promise<string> {
  const hit = latestCache.get(apiUrl)
  if (hit && Date.now() - hit.at < LATEST_TTL_MS) return hit.tag
  const { data } = await ghGet<GithubRelease>(`${apiUrl}/releases/latest`)
  latestCache.set(apiUrl, { tag: data.tag_name, at: Date.now() })
  return data.tag_name
}

export async function getReleaseByTag(apiUrl: string, tag: string): Promise<GithubRelease> {
  return (await ghGet<GithubRelease>(`${apiUrl}/releases/tags/${encodeURIComponent(tag)}`)).data
}

export async function getRepo(
  apiUrl: string
): Promise<{ name: string; description: string | null; html_url: string }> {
  return (await ghGet<{ name: string; description: string | null; html_url: string }>(apiUrl)).data
}
