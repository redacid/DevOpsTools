import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // e2e/ and scripts/screenshots/ hold Playwright scripts, run separately against the built app.
    exclude: ['e2e/**', 'scripts/**', 'node_modules/**', 'out/**', 'dist/**']
  }
})
