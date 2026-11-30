import { spawn } from 'child_process'
import { app, BrowserWindow } from 'electron'
import type { InstallKind, InstallResult, Task, UpdateInfo } from '../shared/types'
import { releaseAssets } from './assets'
import { getLatestTag, getReleaseByTag, type GithubRelease } from './github'
import { installTask, planInstall, replaceAppImage } from './installer'
import { logger } from './logger'
import { getSettings } from './settings'
import { RELEASE_PUBLIC_KEY, verifySums } from './signature'
import { systemInfo } from './sysinfo'

const REPO_URL = 'https://github.com/redacid/DevOpsTools'
const API_URL = 'https://api.github.com/repos/redacid/DevOpsTools'
const NAME = 'devopstools'
const STARTUP_DELAY_MS = 15_000
const INTERVAL_MS = 2 * 60 * 60 * 1000

/** Compares versions like 0.5.1, v1.0.0-rc.1: numeric parts first, a pre-release sorts lower. */
export function compareVersions(a: string, b: string): number {
  const parse = (v: string): [number[], string] => {
    const [core, pre = ''] = v.trim().replace(/^v/i, '').split('-', 2)
    return [core.split('.').map((n) => Number(n) || 0), pre]
  }
  const [ca, pa] = parse(a)
  const [cb, pb] = parse(b)
  for (let i = 0; i < Math.max(ca.length, cb.length); i++) {
    const d = (ca[i] ?? 0) - (cb[i] ?? 0)
    if (d) return Math.sign(d)
  }
  if (pa === pb) return 0
  if (!pa) return 1
  if (!pb) return -1
  return pa.localeCompare(pb, undefined, { numeric: true })
}

export function installKind(): InstallKind {
  if (process.env.APPIMAGE) return 'appimage'
  if (!app.isPackaged) return 'dev'
  const sys = systemInfo()
  if (sys.supportsDeb) return 'deb'
  if (sys.supportsRpm) return 'rpm'
  return 'unknown'
}

const UNSUPPORTED: Partial<Record<InstallKind, string>> = {
  dev: 'Running from source; update with git pull',
  unknown: 'Neither dpkg nor rpm found; download the AppImage from the release page'
}

/** The app as a package-list entry, so deb/rpm updates go through the normal installer. */
function selfTask(kind: InstallKind): Task {
  return {
    name: NAME,
    description: 'DevOps Tools',
    binary_name: NAME,
    install_type: 'github',
    version_cmd: '--version',
    enabled: true,
    install_version: 'latest',
    disable_version_check: true,
    github: {
      url: REPO_URL,
      api_url: API_URL,
      parse_release_notes: false,
      asset_type: kind === 'rpm' ? 'rpm_based' : 'deb_based'
    }
  }
}

let last: UpdateInfo | undefined
let installed: string | undefined

const send = (channel: string, payload: unknown): void =>
  BrowserWindow.getAllWindows().forEach((w) => w.webContents.send(channel, payload))

export async function checkForUpdate(): Promise<UpdateInfo> {
  const current = app.getVersion()
  const latest = await getLatestTag(API_URL)
  const release = await getReleaseByTag(API_URL, latest)
  const kind = installKind()
  last = {
    current,
    latest: latest.replace(/^v/i, ''),
    available: compareVersions(latest, current) > 0,
    kind,
    unsupported: UNSUPPORTED[kind],
    releaseUrl: `${REPO_URL}/releases/tag/${encodeURIComponent(latest)}`,
    notes: release.body ?? '',
    checkedAt: Date.now()
  }
  logger.i(
    'update',
    `Current ${current}, latest ${latest}${last.available ? ' (update available)' : ''}`
  )
  return last
}

export const lastUpdateInfo = (): UpdateInfo | undefined => last
export const installedUpdate = (): string | undefined => installed

async function fetchText(url: string): Promise<string> {
  if (!url.startsWith('https://')) throw new Error(`Refusing non-HTTPS download: ${url}`)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  return res.text()
}

/**
 * The sha256 of `fileName` from the release's signed SHA256SUMS. With a release key built in,
 * an unsigned or wrongly signed release is refused; without one, undefined (GitHub's own asset
 * digests are used instead).
 */
export async function signedSha256(
  release: GithubRelease,
  fileName: string
): Promise<string | undefined> {
  if (!RELEASE_PUBLIC_KEY) return undefined
  const asset = (name: string): string | undefined =>
    release.assets?.find((a) => a.name === name)?.browser_download_url
  const sumsUrl = asset('SHA256SUMS')
  const sigUrl = asset('SHA256SUMS.sig')
  if (!sumsUrl || !sigUrl)
    throw new Error(`Release ${release.tag_name} is not signed; not installing it`)
  const { version, files } = verifySums(
    await fetchText(sumsUrl),
    await fetchText(sigUrl),
    RELEASE_PUBLIC_KEY
  )
  // A validly signed but older list re-published under a new tag must not downgrade the app.
  const tag = release.tag_name.replace(/^v/i, '')
  if (version !== tag) {
    throw new Error(`Signed SHA256SUMS is for version ${version ?? '(none)'}, not ${tag}`)
  }
  if (compareVersions(version, app.getVersion()) <= 0) {
    throw new Error(`Signed release ${version} is not newer than ${app.getVersion()}`)
  }
  if (!fileName.includes(`_${version}_`)) {
    throw new Error(`${fileName} does not belong to version ${version}`)
  }
  const sha = files.get(fileName)
  if (!sha)
    throw new Error(`${fileName} is not listed in the signed SHA256SUMS of ${release.tag_name}`)
  logger.i('update', `Signature of ${release.tag_name} verified; ${fileName} sha256 ${sha}`)
  return sha
}

/** Installs the latest release the same way this copy was installed. */
export async function installUpdate(): Promise<InstallResult> {
  try {
    return await installLatest()
  } catch (err) {
    // Signature and download problems come back as a result the UI can show.
    logger.e('update', 'Update failed', err)
    return { ok: false, message: (err as Error).message }
  }
}

async function installLatest(): Promise<InstallResult> {
  const info = last ?? (await checkForUpdate())
  if (info.unsupported) return { ok: false, message: info.unsupported }
  if (!info.available) return { ok: false, message: `${info.current} is the latest version` }

  let res: InstallResult
  if (info.kind === 'appimage') {
    const release = await getReleaseByTag(API_URL, info.latest)
    const asset = releaseAssets(selfTask(info.kind), release).find((a) =>
      /x86_64\.AppImage$/i.test(a.name)
    )
    if (!asset) return { ok: false, message: `No AppImage in release ${info.latest}` }
    const sha256 = (await signedSha256(release, asset.name)) ?? asset.sha256
    res = await replaceAppImage(
      NAME,
      { url: asset.url, fileName: asset.name, sha256 },
      process.env.APPIMAGE!
    )
  } else {
    const task = selfTask(info.kind)
    const plan = await planInstall(task)
    const signed = await signedSha256(await getReleaseByTag(API_URL, plan.version), plan.fileName)
    res = await installTask(task, signed ? { ...plan, sha256: signed } : plan)
  }
  if (res.ok) {
    installed = info.latest
    send('update:installed', info.latest)
  }
  return res
}

/** Starts the new version and quits. */
export function restart(): void {
  // Let the new process take the single-instance lock while this one is still exiting.
  app.releaseSingleInstanceLock()
  // Start the new version ourselves rather than with app.relaunch(): in packaged builds
  // Electron's relaunch helper leaves the new process with no_new_privs set, after which sudo
  // can't work at all. An AppImage is started from its file (the old image gets unmounted).
  const image = process.env.APPIMAGE
  const target = image ?? process.execPath
  const env = { ...process.env }
  if (image) for (const k of ['APPIMAGE', 'APPDIR', 'ARGV0', 'OWD']) delete env[k]
  // Close inherited descriptors first (Chromium leaves some open across exec); otherwise the new
  // process keeps files of the old one open (for an AppImage, its image stays mounted).
  const closeFds =
    'for f in /proc/$$/fd/*; do n=${f##*/}; [ "$n" -gt 2 ] && eval "exec $n>&-"; done; exec "$0" "$@"'
  spawn('bash', ['-c', closeFds, target, ...process.argv.slice(1)], {
    detached: true,
    stdio: 'ignore',
    env
  }).unref()
  app.exit(0)
}

async function tick(): Promise<void> {
  const mode = getSettings().settings.update_mode ?? 'notify'
  if (mode === 'off' || installed) return
  try {
    const info = await checkForUpdate()
    if (!info.available) return
    if (mode === 'auto' && !info.unsupported) {
      logger.i('update', `Installing ${info.latest} automatically`)
      send('update:installing', info)
      const res = await installUpdate()
      if (!res.ok) send('update:available', { ...info, error: res.message })
    } else {
      send('update:available', info)
    }
  } catch (err) {
    logger.w('update', 'Update check failed', err)
  }
}

let timer: NodeJS.Timeout | undefined

/** Checks shortly after start and then every 2 hours; the mode is read on every check. */
export function startUpdateChecks(): void {
  setTimeout(tick, STARTUP_DELAY_MS)
  timer ??= setInterval(tick, INTERVAL_MS)
}

/** Called after settings are saved: turning checks on shouldn't wait up to 2 hours. */
export function onUpdateModeChanged(): void {
  if ((getSettings().settings.update_mode ?? 'notify') !== 'off') void tick()
}
