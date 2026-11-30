import { defineConfig } from '@playwright/test'

// UI tests drive the built app (out/) through Electron; run `npm run test:e2e`.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 1,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { trace: 'retain-on-failure' }
})
