import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // e2e/ holds Playwright UI tests, run separately against the built app.
    exclude: ['e2e/**', 'node_modules/**', 'out/**', 'dist/**']
  }
})
