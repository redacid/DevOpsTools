import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page
} from '@playwright/test'

let app: ElectronApplication
let page: Page
let home: string
const errors: string[] = []

// A fresh HOME per run: default settings, empty package list, no saved UI state.
test.beforeAll(async () => {
  home = mkdtempSync(join(tmpdir(), 'devopstools-e2e-'))
  app = await electron.launch({
    args: ['.'],
    env: { ...process.env, HOME: home, LANG: 'en_US.UTF-8' }
  })
  page = await app.firstWindow()
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForSelector('nav')
})

test.afterAll(async () => {
  await app?.close()
  rmSync(home, { recursive: true, force: true })
})

// Opens a page through the menu, unfolding its section first if needed.
const go = async (label: string): Promise<void> => {
  const link = page.locator('nav a', { hasText: label }).first()
  if (!(await link.isVisible())) {
    const section = link.locator(
      'xpath=ancestor::div[.//button[contains(@class,"nav-section")]][1]'
    )
    await section.locator('button.nav-section').first().click()
  }
  await link.click()
}
const main = (): ReturnType<Page['locator']> => page.locator('main')

test('starts on an empty package list with the version in the title', async () => {
  await expect(main().getByText('Package list is empty')).toBeVisible()
  const title = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].getTitle()
  )
  expect(title).toMatch(/^DevOpsTools \d+\.\d+\.\d+ \(/)
})

test('only Installer is unfolded at start; sections unfold on click', async () => {
  await expect(page.locator('nav a', { hasText: 'Packages' })).toBeVisible()
  await expect(page.locator('nav a', { hasText: 'Subnet Calculator' })).toBeHidden()
  await page.locator('nav button.nav-section', { hasText: 'Network' }).click()
  await expect(page.locator('nav a', { hasText: 'Subnet Calculator' })).toBeVisible()
})

test('every page opens without errors', async () => {
  const labels = await page.locator('nav a').allInnerTexts()
  expect(labels.length).toBeGreaterThan(20)
  for (const label of labels) {
    const name = label.split('\n')[0].trim()
    await go(name)
    await expect(page.locator('header')).toContainText(name)
    // Lazy pages show a loader first; wait until the page itself rendered something.
    await expect(
      main().locator('input:visible, textarea:visible, table:visible, button:visible').first()
    ).toBeVisible()
  }
  expect(errors).toEqual([])
})

test('subnet calculator', async () => {
  await go('Subnet Calculator')
  const ip = main().getByLabel('IP address', { exact: true })
  await ip.fill('10.20.37.140/22')
  await expect(main().getByText('10.20.36.0/22').first()).toBeVisible()
  await expect(main().getByText('1,022')).toBeVisible()
})

test('base64 encodes UTF-8', async () => {
  await go('Base64 Tool')
  await main().locator('textarea:visible').first().fill('Hi!🙂')
  await expect(main().locator('textarea:visible').nth(1)).toHaveValue('SGkh8J+Zgg==')
})

test('regex generator builds a pattern that matches the sample', async () => {
  await go('Regex Tester')
  await main().getByRole('button', { name: 'Generate from text' }).click()
  await expect(main().getByText('3 matches')).toBeVisible()
})

test('JWT encoder signs a token the decoder verifies', async () => {
  await go('JWT Encoder & Decoder')
  await main()
    .locator('label:visible')
    .filter({ hasText: /^Encode$/ })
    .click()
  // Add a claim from the catalogue and set it through its editor.
  await main().getByRole('button', { name: 'Add claim' }).click()
  await page.getByRole('menuitem', { name: /email_verified/ }).click()
  await expect(
    main().getByText('Whether the identity provider has verified the email address.')
  ).toBeVisible()
  await expect(main().locator('pre:visible', { hasText: '"email_verified": true' })).toBeVisible()
  await main().getByRole('button', { name: 'Generate secret' }).click()
  const secret = await main().getByPlaceholder('secret').inputValue()
  await main().getByRole('button', { name: 'Open in decoder' }).click()
  await expect(main().getByText('HS256').first()).toBeVisible()
  await main().getByPlaceholder('Shared secret').fill(secret)
  await main().getByLabel('Secret is base64 encoded').check()
  await main().getByRole('button', { name: 'Verify' }).click()
  await expect(main().getByText('Signature verified')).toBeVisible()
})

test('Ctrl+K jumps to a page', async () => {
  await page.keyboard.press('Control+k')
  const search = page.getByPlaceholder('Go to page…')
  await expect(search).toBeFocused()
  await search.fill('cron')
  await page.keyboard.press('Enter')
  await expect(page.locator('header')).toContainText('Cron Expression')
  await expect(main().getByText('At 02:30, on Monday through Friday')).toBeVisible()
})

test('state survives switching pages', async () => {
  await go('Unix Timestamp')
  const input = main().getByLabel('Timestamp or date')
  await input.fill('0')
  await go('Subnet Calculator')
  await go('Unix Timestamp')
  await expect(input).toHaveValue('0')
  await expect(main().getByText('1970-01-01T00:00:00.000Z')).toBeVisible()
})

test('switching to Ukrainian reloads the interface', async () => {
  await page.evaluate(() => {
    localStorage.setItem('devopstools:lang', 'uk')
    location.reload()
  })
  await expect(page.locator('nav')).toContainText('Пакети')
  await page.evaluate(() => localStorage.removeItem('devopstools:lang'))
})
