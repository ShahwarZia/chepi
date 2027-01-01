import { chromium } from 'playwright-core'
import { PORT } from './build.js'

export const ORIGIN = `http://localhost:${PORT}`
export const REAL = `${ORIGIN}/chepi/`
export const PREVIEW = `${ORIGIN}/chepi/preview/`

export function launch() {
  return chromium.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
    args: ['--no-sandbox'],
  })
}

/** A phone like the one in docs/design.png, with the same space for the status bar. */
export async function newPhone(browser, { scale = 1, ...options } = {}) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: scale,
    ...options,
  })
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34 } })
  page.problems = []
  page.on('pageerror', (error) => page.problems.push(String(error)))
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') page.problems.push(message.text())
  })
  return { context, page, cdp }
}

export async function waitForServiceWorker(page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
}
