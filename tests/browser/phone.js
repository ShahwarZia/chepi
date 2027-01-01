import { mkdtempSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { PORT } from './build.js'

export const ORIGIN = `http://localhost:${PORT}`
export const REAL = `${ORIGIN}/chepi/`
export const PREVIEW = `${ORIGIN}/chepi/preview/`

const CHROME = { executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] }
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }

export function launch() {
  return chromium.launch(CHROME)
}

/** Opens the app like a phone with the status bar and home indicator of docs/design.png. */
export async function newPage(context) {
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34 } })
  page.problems = []
  page.on('pageerror', (error) => page.problems.push(String(error)))
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') page.problems.push(message.text())
  })
  return { page, cdp }
}

export async function newPhone(browser, { scale = 1 } = {}) {
  const context = await browser.newContext({ ...PHONE, deviceScaleFactor: scale })
  context.setDefaultTimeout(10_000)
  return { context, ...(await newPage(context)) }
}

/** Chrome can limit the storage only of a profile on disk, not of the usual private one. */
export async function newPhoneWithProfile() {
  const folder = mkdtempSync(join(tmpdir(), 'chepi-profile-'))
  const context = await chromium.launchPersistentContext(folder, { ...CHROME, ...PHONE })
  context.setDefaultTimeout(10_000)
  // Chrome still writes for a moment after it was closed. A leftover folder is no problem.
  context.on('close', () => rm(folder, { recursive: true, force: true, maxRetries: 10 }).catch(() => undefined))
  return { context, ...(await newPage(context)) }
}

export async function waitForServiceWorker(page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
}
