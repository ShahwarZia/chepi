import { afterAll, beforeAll, expect, test } from 'vitest'
import { onScreen, openCollage, savedPicture, wrongPixels } from './collage.js'
import { middleOf, touch } from './gestures.js'
import { launch } from './phone.js'
import { samplePhotos } from './samples.js'

const SAMPLE = 'Schöne Grüße!\nسالگرہ مبارک ہو\nHäppy  2027 ÄÖÜ ß'

let browser
let photos
beforeAll(async () => {
  browser = await launch()
  photos = await samplePhotos(browser, 1)
})
afterAll(() => browser.close())

// Every font, every alignment, with and without a label, and light, dark and coloured letters
test.each([
  [['Hanken Grotesk', 'Black', 'Centre', true], ['Caveat', 'Kite red', 'Left', true]],
  [['DM Serif Display', 'White', 'Right', true], ['Lobster', 'Sage', 'Centre', false]],
  [['Rubik Mono One', 'Night blue', 'Left', false], ['Special Elite', 'Blush', 'Right', true]],
])('the saved picture matches the screen: %j and %j', async (...styles) => {
  const { context, page, cdp, button } = await openCollage(browser, photos, { scale: 3 })
  await button('Text').tap()
  await button('Add text').tap()
  await page.locator('.bar.ready').waitFor()
  await page.getByRole('textbox', { name: 'Your text' }).fill(SAMPLE)
  await button('Done').tap()
  const text = page.locator('.stage .sticker')
  const screens = []
  const saved = []
  for (const [index, [font, color, align, label]] of styles.entries()) {
    await button('Font').tap()
    await button(font).tap()
    await button('Colour').tap()
    await button(color).tap()
    await button('Style').tap()
    await button(align).tap()
    if (((await button('Label').getAttribute('aria-pressed')) === 'true') !== label) await button('Label').tap()
    // The second one is turned and larger.
    if (index === 1) {
      const handle = await middleOf(page.locator('.handle.turn'))
      await touch(page, cdp, [[handle, [handle[0] + 10, handle[1] + 45]]], { steps: 10 })
    }
    await button('Pictures').tap()
    await page.waitForTimeout(400)
    screens.push(await onScreen(page))
    await button('Share').tap()
    saved.push(await savedPicture(page))
    await button('Back to editing').tap()
    await button('Text').tap()
    await text.tap()
  }
  for (const index of [0, 1]) {
    const same = await wrongPixels(page, screens[index], saved[index])
    const other = await wrongPixels(page, screens[index], saved[1 - index])
    expect(same).toBeLessThan(0.1)
    expect(other).toBeGreaterThan(1)
  }
  expect(page.problems).toEqual([])
  await context.close()
})
