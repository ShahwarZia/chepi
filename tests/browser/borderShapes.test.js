import { afterAll, beforeAll, expect, test } from 'vitest'
import { onScreen, openCollage, savedPicture, wrongPixels } from './collage.js'
import { middleOf, touch } from './gestures.js'
import { launch } from './phone.js'
import { samplePhotos } from './samples.js'

let browser
let photos
beforeAll(async () => {
  browser = await launch()
  photos = await samplePhotos(browser, 9)
})
afterAll(() => browser.close())

const setSlider = (page, name, value) =>
  page.getByRole('slider', { name }).evaluate((slider, value) => {
    slider.value = value
    slider.dispatchEvent(new Event('input'))
    slider.dispatchEvent(new Event('change'))
  }, String(value))

/** Moves the first line that is still at its place by some pixels. */
async function dragLine(page, cdp, index, x, y) {
  const line = page.locator('.stage .handle').nth(index)
  const from = await middleOf(line)
  await touch(page, cdp, [[from, [from[0] + x, from[1] + y]]], { steps: 10, hold: 100 })
}

// Each shape gets thin, wide and different borders, hearts and stars, and dragged lines.
test.each(['1:1', '4:5', '9:16', '2:3', '3:2'])(
  'hearts and stars on the borders: the saved picture matches the screen in %s',
  async (shape) => {
    const { context, page, cdp, button } = await openCollage(browser, photos.slice(0, 5), { scale: 3 })
    await button('Frames').tap()
    await button('Shape').tap()
    await button(shape).tap()
    await button('Colour').tap()
    await button('Kite red').tap()
    const screens = []
    const saved = []
    for (const [pattern, between, outside] of [['Hearts', 20, 20], ['Stars', 60, 45], ['Hearts', 35, 60], ['Stars', 15, 0]]) {
      await button('Pattern').tap()
      await button(pattern).tap()
      await button('Borders').tap()
      await setSlider(page, 'Between', between)
      await setSlider(page, 'Outside', outside)
      if (screens.length === 1) {
        await dragLine(page, cdp, 0, 0, 20)
        await dragLine(page, cdp, 1, 25, 0)
      }
      await button('Pictures').tap()
      await page.waitForTimeout(300)
      screens.push(await onScreen(page))
      await button('Share').tap()
      saved.push(await savedPicture(page))
      await button('Back to editing').tap()
      await button('Frames').tap()
    }
    for (const [number, screen] of screens.entries()) {
      expect(await wrongPixels(page, screen, saved[number]), `${number} in ${shape}`).toBeLessThan(0.3)
      expect(await wrongPixels(page, screen, saved[(number + 1) % 4]), `${number} in ${shape}`).toBeGreaterThan(1)
    }
    expect(page.problems).toEqual([])
    await context.close()
  },
)

test('the shapes follow a dragged line, without a pause, and undo brings them back', async () => {
  const { context, page, cdp, button } = await openCollage(browser, photos)
  await button('Frames').tap()
  await button('Pattern').tap()
  await button('Hearts').tap()
  await button('Borders').tap()
  // Thin borders have the most shapes.
  await setSlider(page, 'Between', 5)
  await setSlider(page, 'Outside', 5)
  const path = () => page.locator('.stage .background path').getAttribute('d')
  const before = await path()
  await page.evaluate(() => {
    window.longest = 0
    window.changes = 0
    new MutationObserver(() => window.changes++).observe(document.querySelector('.stage .background path'), {
      attributes: true,
    })
    let last = performance.now()
    const frame = (now) => {
      window.longest = Math.max(window.longest, now - last)
      last = now
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
  await dragLine(page, cdp, 0, 0, 40)
  const { longest, changes } = await page.evaluate(() => ({ longest: window.longest, changes: window.changes }))
  console.log(`longest pause ${Math.round(longest)} ms, ${before.match(/M/g).length} shapes, ${changes} changes`)
  expect(changes).toBeGreaterThan(5)
  expect(longest).toBeLessThan(150)
  const after = await path()
  expect(after).not.toBe(before)
  await button('Undo').tap()
  expect(await path()).toBe(before)

  // A photo that moves does not touch them.
  const counted = await page.evaluate(() => window.changes)
  await button('Pictures').tap()
  const photo = await middleOf(button('Photo 5'))
  await touch(page, cdp, [[photo, [photo[0] + 30, photo[1] + 30]]], { hold: 100 })
  expect(await page.evaluate(() => window.changes)).toBe(counted)
  expect(page.problems).toEqual([])
  await context.close()
})
