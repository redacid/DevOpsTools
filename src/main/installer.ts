import { BrowserWindow } from 'electron'
import { createHash } from 'crypto'
import { homedir } from 'os'
import {
  chmodSync,
  copyFileSync,
  createReadStream,
  createWriteStream,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync
} from 'fs'
import { basename, dirname, join, resolve } from 'path'
import { Readable, Transform } from 'stream'
import { pipeline } from 'stream/promises'
import { createGunzip } from 'zlib'
import type { AssetType, InstallPlan, InstallProgress, InstallResult, Task } from '../shared/types'
import { getFileType, rankAssets, releaseAssets } from './assets'
import { describeElevated, runElevated } from './elevate'
import { getLatestTag, getReleaseByTag } from './github'
import { logger } from './logger'
import { run, type RunResult } from './run'
import { getSettings } from './settings'
import { artifactPath, listInstalls, recordInstall } from './history'
import { getInstalledVersion } from './version'

const binName = (t: Task): string => t.binary_name || t.name
const targetPath = (t: Task): string =>
  join(getSettings().settings.install_path || '/usr/local/bin', binName(t))

// ---------- plan ----------

async function resolveGithub(task: Task): Promise<Omit<InstallPlan, 'steps'>> {
  const gh = task.github
  if (!gh?.api_url) throw new Error('GitHub API URL is not set')
  const version =
    !task.install_version || task.install_version === 'latest'
      ? await getLatestTag(gh.api_url)
      : task.install_version
  const assets = releaseAssets(task, await getReleaseByTag(gh.api_url, version))
  // Prefer the file chosen in the task editor; fall back to the best match for this system.
  const saved = assets.find((a) => a.name === gh.asset)
  if (saved) {
    const type = (gh.asset_type as AssetType) || getFileType(saved.name)
    return { url: saved.url, fileName: saved.name, type, version, sha256: saved.sha256 }
  }
  const best = rankAssets(task, assets)[0]
  if (!best) throw new Error(`No file for this system in release ${version}`)
  return { url: best.url, fileName: best.name, type: best.type, version, sha256: best.sha256 }
}

/** Downloads end up installed as root, so plain http (trivially tampered with) is refused. */
function requireHttps(url: string): void {
  if (new URL(url).protocol !== 'https:') throw new Error(`Refusing non-HTTPS download: ${url}`)
}

/**
 * Expected sha256 for a package link: a hex digest as is, or the URL of a checksum file
 * (`<hex>`, `<hex>  file` or a SHA256SUMS list, where the line for this file is used).
 */
export async function resolveChecksum(
  spec: string | undefined,
  fileName: string
): Promise<string | undefined> {
  const s = spec?.trim()
  if (!s) return undefined
  if (/^[0-9a-f]{64}$/i.test(s)) return s.toLowerCase()
  if (!/^https:\/\//i.test(s))
    throw new Error('Checksum must be a sha256 hex digest or an https:// URL of a checksum file')
  const res = await fetch(s)
  if (!res.ok) throw new Error(`Checksum file: HTTP ${res.status} for ${s}`)
  return pickChecksum(await res.text(), fileName, s)
}

export function pickChecksum(text: string, fileName: string, source = 'checksum file'): string {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  const hex = (l: string): string | undefined => l.match(/\b[0-9a-f]{64}\b/i)?.[0].toLowerCase()
  const forFile = lines.find((l) =>
    l.split(/\s+\*?/).some((w) => w.replace(/^\*/, '') === fileName)
  )
  const digest = forFile
    ? hex(forFile)
    : lines.length === 1 || lines.filter(hex).length === 1
      ? hex(lines.find(hex) ?? '')
      : undefined
  if (!digest) throw new Error(`No sha256 for ${fileName} in ${source}`)
  return digest
}

async function resolvePackage(task: Task): Promise<Omit<InstallPlan, 'steps'>> {
  const link = task.package?.link
  if (!link) throw new Error('Package link is not set')
  requireHttps(link)
  const fileName = basename(new URL(link).pathname) || 'download'
  const sha256 = await resolveChecksum(task.package?.sha256, fileName)
  return { url: link, fileName, type: getFileType(fileName), version: task.install_version, sha256 }
}

function sh(cmd: string, sudo: boolean): string[] {
  return sudo ? ['sudo', 'sh', '-c', cmd] : ['sh', '-c', cmd]
}

export async function planInstall(task: Task): Promise<InstallPlan> {
  const base =
    task.install_type === 'github' ? await resolveGithub(task) : await resolvePackage(task)
  const target = targetPath(task)
  const steps = [
    `Download ${base.fileName}`,
    base.sha256 ? `Verify sha256 ${base.sha256}` : 'No checksum published — integrity not verified'
  ]
  const unpack = task.package?.after_unpack_install_cmd
  switch (base.type) {
    case 'deb_based':
      steps.push(describeElevated(['dpkg', '-i', base.fileName]))
      break
    case 'rpm_based':
      steps.push(describeElevated(['rpm', '-U', '--replacepkgs', base.fileName]))
      break
    case 'package':
      steps.push(`Extract ${base.fileName}`)
      if (task.install_type === 'package' && unpack?.flag) {
        steps.push((unpack.sudo ? 'sudo ' : '') + unpack.cmd + '  (in extracted dir)')
      } else {
        steps.push(describeElevated(['install', '-m', '755', `<${binName(task)}>`, target]))
      }
      break
    case 'binary':
      steps.push(describeElevated(['install', '-m', '755', base.fileName, target]))
      break
  }
  const after = task.github?.after_install_cmd ?? task.package?.after_install_cmd
  if (after?.flag && after.cmd) steps.push(sh(after.cmd, after.sudo).join(' '))
  return { ...base, steps }
}

// ---------- execution ----------

function emit(p: InstallProgress): void {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send('install:progress', p)
}

async function download(
  url: string,
  dir: string,
  fallbackName: string,
  sha256: string | undefined,
  onPct: (p: number) => void
): Promise<string> {
  requireHttps(url)
  const res = await fetch(url)
  if (!res.ok || !res.body) throw new Error(`Download failed: HTTP ${res.status}`)
  requireHttps(res.url) // a redirect may have downgraded the scheme
  const cd = res.headers.get('content-disposition') ?? ''
  const fromHeader =
    cd.match(/filename\*=(?:UTF-8'')?([^;]+)/i)?.[1] ?? cd.match(/filename="?([^";]+)"?/i)?.[1]
  // Header-supplied names are untrusted: keep only the basename.
  const name = basename(fromHeader ? decodeURIComponent(fromHeader) : fallbackName)
  const file = join(dir, name)
  const total = Number(res.headers.get('content-length') ?? 0)
  let done = 0
  const hash = createHash('sha256')
  const counter = new Transform({
    transform(chunk, _enc, cb) {
      done += chunk.length
      hash.update(chunk)
      if (total) onPct(done / total)
      cb(null, chunk)
    }
  })
  await pipeline(Readable.fromWeb(res.body as never), counter, createWriteStream(file))
  const actual = hash.digest('hex')
  logger.i('install', `Downloaded ${url} -> ${file} (${done} bytes, sha256 ${actual})`)
  if (sha256 && actual !== sha256.toLowerCase()) {
    throw new Error(`Checksum mismatch for ${name}: expected ${sha256}, got ${actual}`)
  }
  return file
}

/** Unpacks into dir without root. Single compressed files are made executable (likely a binary). */
async function extract(file: string, dir: string, onLine: (l: string) => void): Promise<RunResult> {
  const n = file.toLowerCase()
  const tar = (flags: string): Promise<RunResult> =>
    run('tar', [flags, file, '-C', dir], { onLine })
  if (/\.(tar\.gz|tgz)$/.test(n)) return tar('-xzf')
  if (/\.(tar\.xz|txz)$/.test(n)) return tar('-xJf')
  if (/\.(tar\.bz2|tbz2?)$/.test(n)) return tar('-xjf')
  if (n.endsWith('.tar')) return tar('-xf')
  if (n.endsWith('.zip')) return run('unzip', ['-q', '-o', file, '-d', dir], { onLine })

  let res: RunResult
  let out: string
  if (n.endsWith('.gz')) {
    out = file.slice(0, -3)
    await pipeline(createReadStream(file), createGunzip(), createWriteStream(out))
    res = { code: 0, out: '' }
  } else if (n.endsWith('.bz2')) {
    out = file.slice(0, -4)
    res = await run('bunzip2', ['-kf', file], { onLine })
  } else if (n.endsWith('.xz')) {
    out = file.slice(0, -3)
    res = await run('xz', ['-dkf', file], { onLine })
  } else {
    return { code: -1, out: `Unsupported archive: ${basename(file)}` }
  }
  if (res.code === 0) chmodSync(out, 0o755)
  return res
}

/** Executable file named exactly `name`; otherwise one whose name contains it. */
function findBinary(dir: string, name: string): string | undefined {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => join(d.parentPath, d.name))
    .filter((p) => statSync(p).mode & 0o111)
  const lower = name.toLowerCase()
  return (
    files.find((p) => basename(p) === name) ??
    files.find((p) => basename(p).toLowerCase().includes(lower))
  )
}

let busy = false

/**
 * Downloaded files are later run/installed as root, so the temp root must be a real directory
 * owned by us and closed to other users (e.g. a pre-created /tmp/devopstools from someone else
 * would let them replace the file between download and `sudo install`).
 */
function privateTempRoot(): string {
  const root = getSettings().settings.temp_path || join(homedir(), '.cache', 'devopstools')
  mkdirSync(root, { recursive: true, mode: 0o700 })
  const st = lstatSync(root)
  if (!st.isDirectory() || st.uid !== process.getuid?.()) {
    throw new Error(`temp_path ${root} must be a directory owned by you (not a symlink)`)
  }
  if (st.mode & 0o077) chmodSync(root, 0o700)
  return root
}

export async function installTask(task: Task, plan: InstallPlan): Promise<InstallResult> {
  if (busy) return { ok: false, message: 'Another installation is running' }
  busy = true
  const name = task.name
  const stage = (s: string): void => {
    logger.i('install', `${name}: ${s}`)
    emit({ task: name, stage: s })
  }
  const onLine = (line: string): void => {
    logger.d('install', `${name}: ${line}`)
    emit({ task: name, line })
  }
  const step = async (label: string, p: Promise<RunResult>): Promise<void> => {
    stage(label)
    const r = await p
    if (r.code !== 0)
      throw new Error(`${label} failed (exit ${r.code})${r.out ? `: ${r.out.slice(-500)}` : ''}`)
  }

  let dir: string
  try {
    // Fresh 0700 dir per run inside a private root: never collides with root-owned leftovers
    // from the Kotlin app, and other local users can't swap files before they're installed as root.
    dir = mkdtempSync(join(privateTempRoot(), `${name.replace(/[^\w.-]/g, '_')}-`))
  } catch (err) {
    busy = false
    return { ok: false, message: (err as Error).message }
  }

  try {
    stage(`Downloading ${plan.fileName}`)
    const file = await download(plan.url, dir, plan.fileName, plan.sha256, (percent) =>
      emit({ task: name, percent })
    )
    const target = targetPath(task)
    // Package links can resolve to a different file than the URL suggests (Content-Disposition).
    const type = task.install_type === 'package' ? getFileType(basename(file)) : plan.type

    switch (type) {
      case 'deb_based':
        await step('Installing deb package', runElevated(['dpkg', '-i', file], { onLine }))
        break
      case 'rpm_based':
        await step(
          'Installing rpm package',
          runElevated(['rpm', '-U', '--replacepkgs', file], { onLine })
        )
        break
      case 'binary':
        await step(
          `Installing to ${target}`,
          runElevated(['install', '-m', '755', file, target], { onLine })
        )
        break
      case 'package': {
        const unpackDir = join(dir, 'unpacked')
        mkdirSync(unpackDir)
        await step('Extracting', extract(file, unpackDir, onLine))
        const unpack =
          task.install_type === 'package' ? task.package?.after_unpack_install_cmd : undefined
        if (unpack?.flag && unpack.cmd) {
          // Kotlin semantics: the command's program path is relative to the extracted dir.
          const [prog, ...args] = unpack.cmd.trim().split(/\s+/)
          const argv = [resolve(unpackDir, prog), ...args]
          await step(
            `Running ${unpack.cmd}`,
            unpack.sudo
              ? runElevated(argv, { cwd: unpackDir, onLine })
              : run(argv[0], args, { cwd: unpackDir, onLine })
          )
        } else {
          const bin = findBinary(unpackDir, binName(task))
          if (!bin) throw new Error(`Binary "${binName(task)}" not found in ${plan.fileName}`)
          await step(
            `Installing ${basename(bin)} to ${target}`,
            runElevated(['install', '-m', '755', bin, target], { onLine })
          )
        }
        break
      }
    }

    const after = task.github?.after_install_cmd ?? task.package?.after_install_cmd
    if (after?.flag && after.cmd) {
      const argv = ['sh', '-c', after.cmd]
      await step(
        `Running ${after.cmd}`,
        after.sudo ? runElevated(argv, { onLine }) : run('sh', argv.slice(1), { onLine })
      )
    }

    const installedVersion = await getInstalledVersion(task)
    await keepForRollback(task, plan, type, file, target)
    stage(`Done: ${installedVersion}`)
    return { ok: true, message: `${name} installed`, installedVersion }
  } catch (err) {
    const message = (err as Error).message
    logger.e('install', `${name}: ${message}`)
    emit({ task: name, stage: `Failed: ${message}` })
    return { ok: false, message }
  } finally {
    busy = false
    try {
      rmSync(dir, { recursive: true, force: true })
    } catch (err) {
      logger.w('install', `Could not remove ${dir}`, err)
    }
  }
}

/**
 * Replaces a running AppImage with a newer one: download (checksum verified) into the private
 * temp dir, copy next to the target and rename over it, so the swap is atomic and the running
 * process keeps its mounted old image until restart. No root: the AppImage's folder must be
 * writable by the user.
 */
export async function replaceAppImage(
  name: string,
  plan: Pick<InstallPlan, 'url' | 'fileName' | 'sha256'>,
  target: string
): Promise<InstallResult> {
  if (busy) return { ok: false, message: 'Another installation is running' }
  busy = true
  let dir: string | undefined
  try {
    dir = mkdtempSync(join(privateTempRoot(), `${name}-`))
    emit({ task: name, stage: `Downloading ${plan.fileName}` })
    const file = await download(plan.url, dir, plan.fileName, plan.sha256, (percent) =>
      emit({ task: name, percent })
    )
    emit({ task: name, stage: `Replacing ${target}` })
    const tmp = join(dirname(target), `.${basename(target)}.new`)
    copyFileSync(file, tmp)
    chmodSync(tmp, 0o755)
    renameSync(tmp, target)
    logger.i('install', `${name}: replaced ${target} with ${plan.fileName}`)
    emit({ task: name, stage: 'Done' })
    return { ok: true, message: `${name} updated` }
  } catch (err) {
    const message = (err as Error).message
    logger.e('install', `${name}: ${message}`)
    emit({ task: name, stage: `Failed: ${message}` })
    return { ok: false, message }
  } finally {
    busy = false
    if (dir) rmSync(dir, { recursive: true, force: true })
  }
}

const pkgName = async (type: AssetType, file: string): Promise<string | undefined> => {
  const r =
    type === 'deb_based'
      ? await run('dpkg-deb', ['-f', file, 'Package'])
      : await run('rpm', ['-qp', '--qf', '%{NAME}', file])
  return r.code === 0 ? r.out.trim() : undefined
}

/** Saves the installed artifact under ~/.devopstools/history for rollback and uninstall. */
async function keepForRollback(
  task: Task,
  plan: InstallPlan,
  type: AssetType,
  downloaded: string,
  target: string
): Promise<void> {
  if (task.package?.after_unpack_install_cmd?.flag && task.install_type === 'package') return
  const version = plan.version || 'link'
  if (type === 'deb_based' || type === 'rpm_based') {
    recordInstall(task.name, version, type, downloaded, {
      packageName: await pkgName(type, downloaded)
    })
  } else {
    recordInstall(task.name, version, type, target, { target })
  }
}

/** Runs one elevated step with progress, under the same lock as installs. */
async function exclusive(
  name: string,
  steps: (stage: (s: string) => void, onLine: (l: string) => void) => Promise<string>
): Promise<InstallResult> {
  if (busy) return { ok: false, message: 'Another installation is running' }
  busy = true
  const stage = (s: string): void => {
    logger.i('install', `${name}: ${s}`)
    emit({ task: name, stage: s })
  }
  const onLine = (line: string): void => emit({ task: name, line })
  try {
    const message = await steps(stage, onLine)
    stage(message)
    return { ok: true, message }
  } catch (err) {
    const message = (err as Error).message
    logger.e('install', `${name}: ${message}`)
    emit({ task: name, stage: `Failed: ${message}` })
    return { ok: false, message }
  } finally {
    busy = false
  }
}

const check = (label: string, r: RunResult): void => {
  if (r.code !== 0)
    throw new Error(`${label} failed (exit ${r.code})${r.out ? `: ${r.out.slice(-500)}` : ''}`)
}

/**
 * Removes a package: dpkg -r / rpm -e for native packages, otherwise the binary in install_path.
 * Uses the last recorded install to know which; falls back to the binary path.
 */
export function uninstallTask(task: Task): Promise<InstallResult> {
  return exclusive(task.name, async (stage, onLine) => {
    const rec = listInstalls(task.name)[0]
    if (rec?.packageName && rec.type === 'deb_based') {
      stage(`Removing deb package ${rec.packageName}`)
      check('dpkg -r', await runElevated(['dpkg', '-r', rec.packageName], { onLine }))
    } else if (rec?.packageName && rec.type === 'rpm_based') {
      stage(`Removing rpm package ${rec.packageName}`)
      check('rpm -e', await runElevated(['rpm', '-e', rec.packageName], { onLine }))
    } else {
      const target = rec?.target ?? targetPath(task)
      if (!existsSync(target)) {
        throw new Error(
          `${target} does not exist; nothing recorded about how ${task.name} was installed`
        )
      }
      stage(`Removing ${target}`)
      check('rm', await runElevated(['rm', '-f', target], { onLine }))
    }
    return `${task.name} removed`
  })
}

/** Reinstalls a kept version from ~/.devopstools/history (downgrades allowed). */
export function rollbackTask(task: Task, version: string): Promise<InstallResult> {
  return exclusive(task.name, async (stage, onLine) => {
    const rec = listInstalls(task.name).find((r) => r.version === version)
    if (!rec) throw new Error(`${task.name} ${version} is not kept for rollback`)
    const file = artifactPath(rec)
    stage(`Reinstalling ${task.name} ${version}`)
    if (rec.type === 'deb_based') {
      check('dpkg -i', await runElevated(['dpkg', '-i', file], { onLine }))
    } else if (rec.type === 'rpm_based') {
      check(
        'rpm -U',
        await runElevated(['rpm', '-U', '--oldpackage', '--replacepkgs', file], { onLine })
      )
    } else {
      check(
        'install',
        await runElevated(['install', '-m', '755', file, rec.target ?? targetPath(task)], {
          onLine
        })
      )
    }
    return `${task.name} rolled back to ${version}`
  })
}
