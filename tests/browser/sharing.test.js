import { afterAll, beforeAll, expect, test } from 'vitest'
import { difference, onScreen, openCollage as openTestCollage, openPhotos } from './collage.js'
import { middleOf } from './gestures.js'
import { launch } from './phone.js'
import { samplePhotos } from './samples.js'

let browser
let photos
beforeAll(async () => {
  browser = await launch()
  photos = await samplePhotos(browser, 4)
})
afterAll(() => browser.close())

const openCollage = (count, options) => openTestCollage(browser, photos.slice(0, count), options)

/** Replaces the share menu. `answer` is the name of the error, or nothing if sharing works. */
function fakeShareMenu(page, answer) {
  return page.evaluate((answer) => {
    window.shared = []
    navigator.canShare = ({ files }) => files?.length === 1
    navigator.share = async ({ files: [file] }) => {
      const base64 = new Uint8Array(await file.arrayBuffer()).toBase64()
      window.shared.push({ type: file.type, base64, active: navigator.userActivation.isActive })
      if (answer) throw new DOMException('', answer)
    }
  }, answer)
}
const shared = (page) => page.evaluate(() => window.shared)
const finishedScreen = (page) => page.getByAltText('The finished collage')

test('the share icon opens the share menu directly with the present collage', async () => {
  const { context, page, button } = await openCollage(2, { scale: 2 })
  await fakeShareMenu(page)
  await page.waitForTimeout(2500)
  await button('Share').tap()
  await expect.poll(async () => (await shared(page)).length).toBe(1)
  expect(await shared(page)).toMatchObject([{ type: 'image/jpeg', active: true }])

  // After another change, the picture from before must not be shared any more.
  await button('Frames').tap()
  await button('Colour').tap()
  await button('Kite red').tap()
  const screen = await onScreen(page)
  await page.waitForTimeout(2500)
  await button('Share').tap()
  await expect.poll(async () => (await shared(page)).length).toBe(2)
  const [before, after] = await shared(page)
  expect(await difference(page, screen, after)).toBeLessThan(await difference(page, screen, before))
  expect(await finishedScreen(page).count()).toBe(0)
  expect(page.problems).toEqual([])
  await context.close()
})

test('the backup screen appears if the picture is not ready or the menu does not open', async () => {
  const { context, page, button } = await openCollage(2)
  await fakeShareMenu(page)
  await button('Frames').tap()
  await button('Shape').tap()
  await button('1:1').tap()
  await button('Share').tap()
  await finishedScreen(page).waitFor()
  expect(await shared(page)).toEqual([])
  await button('Share').tap()
  await expect.poll(async () => (await shared(page)).length).toBe(1)
  await button('Back to editing').tap()
  expect(await openPhotos(page).count()).toBe(2)

  // The picture is still ready. Closing the menu is not an error.
  await fakeShareMenu(page, 'AbortError')
  await button('Share').tap()
  await expect.poll(async () => (await shared(page)).length).toBe(1)
  expect(await finishedScreen(page).count()).toBe(0)

  await fakeShareMenu(page, 'NotAllowedError')
  await button('Share').tap()
  await finishedScreen(page).waitFor()
  expect(page.problems).toEqual([])
  await context.close()
})

test('the picture is never prepared during a gesture', async () => {
  const { context, page, cdp, button } = await openCollage(4)
  await page.evaluate(() => {
    window.workers = []
    window.Worker = class extends Worker {
      constructor(...args) {
        super(...args)
        window.workers.push('start')
      }
      terminate() {
        super.terminate()
        window.workers.push('end')
      }
    }
  })
  const log = () => page.evaluate(() => window.workers)
  await button('Frames').tap()
  const [x, y] = await middleOf(page.locator('.stage .handle.upright').first())
  const send = (type, dx) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx, y }] })
  await send('touchStart', 0)
  for (const dx of [5, 10, 20]) await send('touchMove', dx)
  await page.waitForTimeout(1500)
  const during = await log()
  await send('touchMove', 25)
  await send('touchEnd')
  // What was running before is over, and nothing new has started.
  expect(during.filter((entry) => entry === 'start').length).toBe(during.filter((entry) => entry === 'end').length)
  await expect.poll(async () => (await log()).length, { timeout: 10_000 }).toBe(during.length + 2)
  await context.close()
})

test('saving with empty slots asks first and says how many', async () => {
  const { context, page, button } = await openCollage(3)
  const remove = async (photo) => {
    await button(photo).tap()
    await button('Remove').tap()
  }
  await remove('Photo 1')
  await button('Share').tap()
  await page.getByText('1 place is still empty.').waitFor()
  await button('Go back').tap()
  expect(await page.getByRole('dialog').count()).toBe(0)
  expect(await openPhotos(page).count()).toBe(2)

  await remove('Photo 2')
  await button('Share').tap()
  await page.getByText('2 places are still empty.').waitFor()
  await fakeShareMenu(page)
  await page.waitForTimeout(2500)
  await button('Save anyway').tap()
  await expect.poll(async () => (await shared(page)).length).toBe(1)
  expect(await shared(page)).toMatchObject([{ active: true }])
  expect(await page.getByRole('dialog').count()).toBe(0)
  expect(page.problems).toEqual([])
  await context.close()
})

test('without a share menu only the press and hold text is shown', async () => {
  const { context, page, button } = await openCollage(2)
  await page.evaluate(() => {
    navigator.canShare = () => false
  })
  await button('Share').tap()
  await page.getByText('Press and hold the picture to save it.', { exact: true }).waitFor()
  expect(await button('Share').count()).toBe(0)
  await context.close()
})
