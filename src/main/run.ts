import { spawn } from 'child_process'

export interface RunResult {
  code: number
  /** stdout + stderr interleaved */
  out: string
}

export interface RunOptions {
  cwd?: string
  /** Written to stdin, then stdin is closed. */
  input?: string
  /** Called for every output line (both streams). */
  onLine?: (line: string) => void
  /** Aborting kills the process. */
  signal?: AbortSignal
  /** Extra environment variables */
  env?: Record<string, string>
}

/** Runs argv without a shell. Never rejects: spawn errors come back as code -1. */
export function run(cmd: string, args: string[], opts: RunOptions = {}): Promise<RunResult> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd: opts.cwd,
      stdio: 'pipe',
      signal: opts.signal,
      env: opts.env ? { ...process.env, ...opts.env } : undefined
    })
    let out = ''
    let partial = ''
    const onData = (buf: Buffer): void => {
      const text = buf.toString()
      out += text
      const lines = (partial + text).split('\n')
      partial = lines.pop() ?? ''
      lines.forEach((l) => opts.onLine?.(l))
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    child.stdin.on('error', () => {}) // child may exit before reading stdin
    child.stdin.end(opts.input)
    // An abort also lands here (AbortError); 'close' still follows with the output so far.
    child.on('error', (err) => err.name !== 'AbortError' && resolve({ code: -1, out: err.message }))
    child.on('close', (code) => {
      if (partial) opts.onLine?.(partial)
      resolve({ code: code ?? -1, out: out.trim() })
    })
  })
}
