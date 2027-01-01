import { afterAll, beforeAll, expect, test } from 'vitest'
import { launch, newPhone, ORIGIN, PREVIEW, REAL, waitForServiceWorker } from './phone.js'

let browser
beforeAll(async () => {
  browser = await launch()
})
afterAll(() => browser.close())

test.each([
  ['the real app', REAL, 'Chepi'],
  ['the preview', PREVIEW, 'Chepi preview'],
])('%s opens offline and only loads its own files', async (_, url, name) => {
  const { context, page } = await newPhone(browser)
  const requests = []
  page.on('request', (request) => requests.push(request.url()))
  await page.goto(url)
  await waitForServiceWorker(page)
  expect(await page.title()).toBe(name)

  const manifest = await page.evaluate(async () =>
    (await fetch(document.querySelector('link[rel=manifest]').href)).json(),
  )
  expect(manifest).toMatchObject({ name, scope: new URL(url).pathname, start_url: new URL(url).pathname })

  await context.setOffline(true)
  await page.reload()
  await page.getByRole('heading', { name: 'My collages' }).waitFor()
  const fonts = await page.evaluate(
    async () => (await document.fonts.load('600 30px "Hanken Grotesk Variable"', 'My collages')).length,
  )
  expect(fonts).toBeGreaterThan(0)
  expect(requests.filter((request) => !request.startsWith(ORIGIN) && !request.startsWith('blob:'))).toEqual([])
  expect(page.problems).toEqual([])
  await context.close()
})

test('the real app and the preview leave each other alone', async () => {
  const { context, page } = await newPhone(browser)
  await page.goto(REAL)
  await waitForServiceWorker(page)
  await page.reload()

  // The service worker of the real app controls /chepi/. It must not answer for the preview.
  const preview = await context.newPage()
  await preview.goto(PREVIEW)
  expect(await preview.title()).toBe('Chepi preview')
  await waitForServiceWorker(preview)

  await context.setOffline(true)
  await page.reload()
  expect(await page.title()).toBe('Chepi')
  await preview.reload()
  expect(await preview.title()).toBe('Chepi preview')

  const caches = await page.evaluate(() => window.caches.keys())
  expect(caches).toHaveLength(2)
  await context.close()
})
