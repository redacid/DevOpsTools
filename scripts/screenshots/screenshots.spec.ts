import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { execFileSync } from 'child_process'
import { tmpdir } from 'os'
import { join } from 'path'
import { _electron as electron, test, type ElectronApplication, type Page } from '@playwright/test'

// Screenshots for the README and the docs site: `make screenshots` (needs network for the
// lookups and package versions). Pages that show this machine's own data (System information,
// Logs) are left out on purpose.

const OUT = join(__dirname, '../../docs/images')
// A few well-known tools from the tasks branch, so the package list is not empty.
const TASKS = ['gh', 'helm', 'kubectl', 'terraform', 'trivy', 'yq', 'jq', 'stern', 'kind', 'dive']

let app: ElectronApplication
let page: Page
let home: string

test.beforeAll(async () => {
  home = mkdtempSync(join(tmpdir(), 'devopstools-shots-'))
  const all = JSON.parse(execFileSync('git', ['show', 'tasks:tasks.json']).toString())
  mkdirSync(join(home, '.devopstools'))
  writeFileSync(
    join(home, '.devopstools/tasks.json'),
    JSON.stringify({ tasks: all.tasks.filter((t: { name: string }) => TASKS.includes(t.name)) })
  )
  app = await electron.launch({
    args: ['.'],
    env: { ...process.env, HOME: home, LANG: 'en_US.UTF-8', TZ: 'Europe/Kyiv' }
  })
  page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1400, 900))
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.waitForSelector('nav')
  // 24-hour clock regardless of the machine's locale.
  await page.evaluate(() => localStorage.setItem('devopstools:clock', '24h'))
  await page.reload()
  await page.waitForSelector('nav')
  mkdirSync(OUT, { recursive: true })
})

test.afterAll(async () => {
  await app?.close()
  rmSync(home, { recursive: true, force: true })
})

const go = async (label: string): Promise<void> => {
  const link = page.locator('nav a', { hasText: label }).first()
  if (!(await link.isVisible())) {
    await link
      .locator('xpath=ancestor::div[.//button[contains(@class,"nav-section")]][1]')
      .locator('button.nav-section')
      .first()
      .click()
  }
  await link.click()
  await page.waitForTimeout(500)
}

const submit = async (wait = 3000): Promise<void> => {
  await page.locator('main button[type=submit]:visible').first().click()
  await page.waitForTimeout(wait)
}

const shot = async (name: string): Promise<void> => {
  await page.mouse.move(0, 0)
  await page.screenshot({ path: join(OUT, `${name}.png`) })
}

test('screenshots', async () => {
  test.setTimeout(240_000)

  await go('Packages')
  await page.waitForTimeout(8000) // version checks against GitHub
  await shot('packages')

  await go('Subnet Calculator')
  await shot('subnet')

  await go('DNS Lookup')
  await submit()
  await shot('dns')

  await go('TLS Certificate')
  await submit()
  await shot('tls')

  await go('HTTP Client')
  await submit()
  await shot('http')

  await go('Ping & Traceroute')
  await submit(12_000) // 20 probes, 0.5 s apart
  await shot('ping')

  await go('JWT Encoder & Decoder')
  await shot('jwt')

  await go('Format Converter')
  await shot('converter')

  await go('Regex Tester')
  await shot('regex')

  await go('Unix Timestamp')
  await shot('timestamp')

  await go('Cron Expression')
  await shot('cron')

  await go('QR Code')
  await page.locator('main label', { hasText: 'Logo in the centre' }).click()
  await shot('qr')

  await go('Spiral Antenna Calculator')
  await shot('antenna')

  await page.keyboard.press('Control+K')
  await page.keyboard.type('co')
  await page.waitForTimeout(400)
  await shot('palette')
  await page.keyboard.press('Escape')

  await page.emulateMedia({ colorScheme: 'light' })
  await go('Text Diff')
  await shot('diff-light')
})
