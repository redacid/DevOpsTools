import { BrowserWindow } from 'electron'
import { readFileSync } from 'fs'
import { logger } from './logger'
import { run, type RunOptions, type RunResult } from './run'
import { commandExists } from './sysinfo'

/** Kept in main-process memory for this session only; never logged or written anywhere. */
let cachedPassword: string | undefined

const pending = new Map<number, (password: string | null) => void>()
let nextId = 1

/** Asks the renderer to show a password dialog; resolves null if the user cancels. */
function askPassword(retry: boolean): Promise<string | null> {
  const win = BrowserWindow.getAllWindows()[0]
  if (!win) return Promise.resolve(null)
  const id = nextId++
  win.webContents.send('sudo:prompt', { id, retry })
  return new Promise((resolve) => pending.set(id, resolve))
}

export function answerPasswordPrompt(id: number, password: string | null): void {
  pending.get(id)?.(password)
  pending.delete(id)
}

/**
 * True when this process has no_new_privs set: setuid programs (sudo, pkexec) then can't gain
 * root at all, whatever the password. Happens when the app is started by something that sets it.
 */
export function noNewPrivs(status = readStatus()): boolean {
  return /^NoNewPrivs:\s*1\s*$/m.test(status)
}

function readStatus(): string {
  try {
    return readFileSync('/proc/self/status', 'utf8')
  } catch {
    return ''
  }
}

export const NO_NEW_PRIVS_MESSAGE =
  "This DevOpsTools process can't gain root (the no_new_privs flag is set), so sudo fails even " +
  'with the right password. Quit DevOpsTools (from the tray menu if it is there) and start it ' +
  'again from the applications menu.'

export function describeElevated(args: string[]): string {
  return `sudo ${args.join(' ')}`
}

/**
 * Runs argv as root. Order: already root → passwordless sudo → sudo with a password from
 * our own dialog (sent on stdin, never in argv) → pkexec.
 */
export async function runElevated(args: string[], opts: RunOptions = {}): Promise<RunResult> {
  if (process.getuid?.() === 0) return run(args[0], args.slice(1), opts)
  if (noNewPrivs()) {
    logger.e('sudo', 'no_new_privs is set; elevation is impossible in this process')
    return { code: -1, out: NO_NEW_PRIVS_MESSAGE }
  }

  if (commandExists('sudo')) {
    if ((await run('sudo', ['-n', 'true'])).code === 0) {
      return run('sudo', ['-n', '--', ...args], opts)
    }
    for (let attempt = 0; !cachedPassword && attempt < 3; attempt++) {
      const pw = await askPassword(attempt > 0)
      if (pw === null) return { code: -1, out: 'Cancelled: sudo password not provided' }
      // -k: ignore cached timestamp so sudo always consumes the password line from stdin.
      const check = await run('sudo', ['-k', '-S', '-p', '', '-v'], { input: pw + '\n' })
      if (check.code === 0) cachedPassword = pw
      else logger.w('sudo', 'Wrong sudo password')
    }
    if (!cachedPassword) return { code: -1, out: 'sudo authentication failed' }
    const res = await run('sudo', ['-k', '-S', '-p', '', '--', ...args], {
      ...opts,
      input: cachedPassword + '\n'
    })
    // Password changed mid-session or sudo rejected it: forget, so the next call asks again.
    if (/incorrect password|Sorry, try again/i.test(res.out)) cachedPassword = undefined
    return res
  }

  if (commandExists('pkexec')) return run('pkexec', args, opts)
  return { code: -1, out: 'Neither sudo nor pkexec is available' }
}
