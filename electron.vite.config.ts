import { execSync } from 'child_process'
import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import pkg from './package.json'

/** Short commit id of the build, "+" when built with uncommitted changes; "unknown" outside git. */
function commitId(): string {
  try {
    const sha = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
    const dirty = execSync('git status --porcelain --untracked-files=no', {
      encoding: 'utf8'
    }).trim()
    return dirty ? `${sha}+` : sha
  } catch {
    return process.env.GITHUB_SHA?.slice(0, 7) ?? 'unknown'
  }
}

// Shown in the window title and header, so a running copy can be traced to its source.
const define = {
  __APP_VERSION__: JSON.stringify(pkg.version),
  __APP_COMMIT__: JSON.stringify(commitId())
}

export default defineConfig({
  main: { define },
  preload: {},
  renderer: {
    define,
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src')
      }
    },
    plugins: [react()]
  }
})
