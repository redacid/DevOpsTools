import { defineConfig } from '@playwright/test'

// Regenerates docs/images from the built app: `make screenshots`.
export default defineConfig({
  testDir: '.',
  timeout: 300_000,
  workers: 1,
  reporter: 'list'
})
