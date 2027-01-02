import { afterAll, beforeAll, expect, test } from 'vitest'
import { openCollage } from './collage.js'
import { middleOf, moveBy, touch } from './gestures.js'
import { launch } from './phone.js'
import { samplePhotos } from './samples.js'

let browser
let photos
beforeAll(async () => {
  browser = await launch()
  photos = await samplePhotos(browser, 4)
})
afterAll(() => browser.close())

/** A collage with a balloon and a text at the given places, in fractions of the canvas. */
async function openWith(balloon, text, options) {
  const phone = await openCollage(browser, photos.slice(0, options?.photos ?? 4), options)
  const { page, cdp, button } = phone
  const canvas = await page.locator('.stage svg').first().boundingBox()
  const at = ([x, y]) => [canvas.x + x * canvas.width, canvas.y + y * canvas.height]
  const drag = async (name, to) => {
    const from = await middleOf(page.locator('.stage').getByRole('button', { name, exact: true }))
    await moveBy(page, cdp, [from], [to[0] - from[0], to[1] - from[1]])
  }
  await button('Stickers').tap()
  await button('Nature').tap()
  await button('Party').tap()
  await button('Balloon').tap()
  await drag('Balloon', at(balloon))
  await button('Text').tap()
  await button('Add text').tap()
  await page.locator('.bar.ready').waitFor()
  await page.getByRole('textbox', { name: 'Your text' }).fill('Hi')
  await button('Done').tap()
  await page.locator('.bar.ready').waitFor({ state: 'detached' })
  await button('Style').tap()
  await drag('Hi', at(text))
  const mode = () => page.locator('.modes [aria-pressed="true"]').textContent()
  return {
    ...phone,
    at,
    mode: async () => (await mode()).trim(),
    selected: () => page.locator('.stage .sticker[aria-pressed="true"]').getAttribute('aria-label'),
    group: async () => (await page.locator('.groups [aria-pressed="true"]').textContent()).trim(),
  }
}

test('a tap on a sticker or a text selects it and opens its mode, from every mode', async () => {
  // In a grid of 2 x 2, the balloon covers a photo and the text a line, away from its handle.
  const { context, page, button, at, mode, selected, group } = await openWith([0.25, 0.25], [0.5, 0.62])
  for (const from of ['Pictures', 'Frames', 'Stickers', 'Text']) {
    await button(from).tap()
    await page.touchscreen.tap(...at([0.25, 0.25]))
    expect([await mode(), await selected(), await group()], from).toEqual(['Stickers', 'Balloon', 'Party'])
    await button(from).tap()
    await page.touchscreen.tap(...at([0.5, 0.62]))
    expect([await mode(), await selected(), await group()], from).toEqual(['Text', 'Hi', 'Style'])
    // The keyboard only opens with the second tap.
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('TEXTAREA')
  }
  await page.touchscreen.tap(...at([0.5, 0.62]))
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('TEXTAREA')
  await button('Done').tap()

  // Photos never switch the mode, and deselect.
  await page.locator('.bar.ready').waitFor({ state: 'detached' })
  await page.waitForTimeout(300)
  await page.touchscreen.tap(...at([0.8, 0.8]))
  expect(await mode()).toBe('Text')
  expect(await page.locator('.selection').count()).toBe(0)

  // A new collage starts with the first groups again.
  await button('Back to my collages').tap()
  await page.locator('.open').first().tap()
  await button('Stickers').tap()
  expect(await group()).toBe('Recent')
  expect(page.problems).toEqual([])
  await context.close()
})

test('the sticker comes before an empty place, and the handle of a line before the sticker', async () => {
  // Two photos side by side: the handle is in the middle.
  const { context, page, cdp, button, at, mode, selected } = await openWith([0.5, 0.5], [0.25, 0.3], { photos: 2 })
  await button('Pictures').tap()
  await page.touchscreen.tap(...at([0.25, 0.7]))
  await button('Remove').tap()
  // The text lies on the empty place now. No library opens.
  let choosers = 0
  page.on('filechooser', () => choosers++)
  await page.touchscreen.tap(...at([0.25, 0.3]))
  expect([await mode(), await selected()]).toEqual(['Text', 'Hi'])
  expect(choosers).toBe(0)

  await button('Frames').tap()
  await page.touchscreen.tap(...at([0.5, 0.5]))
  expect(await mode()).toBe('Frames')
  const line = async () => (await page.locator('.handle.upright').boundingBox()).x
  const before = await line()
  await touch(page, cdp, [[at([0.5, 0.5]), at([0.6, 0.5])]], { hold: 200 })
  expect(await line()).toBeGreaterThan(before + 20)
  expect(await mode()).toBe('Frames')
  // Beside the line there is only the sticker.
  await page.touchscreen.tap(...at([0.44, 0.47]))
  expect([await mode(), await selected()]).toEqual(['Stickers', 'Balloon'])
  expect(page.problems).toEqual([])
  await context.close()
})

test('with Polaroids too, and not while a photo has to be chosen', async () => {
  const { context, page, button, at, mode, selected } = await openWith([0.27, 0.27], [0.73, 0.75], { layout: 'Layout 4' })
  await button('Frames').tap()
  await page.touchscreen.tap(...at([0.27, 0.27]))
  expect([await mode(), await selected()]).toEqual(['Stickers', 'Balloon'])

  // Swapping: the photo below the sticker is meant.
  const hrefs = () => page.locator('.stage svg svg image').evaluateAll((all) => all.map((one) => one.getAttribute('href')))
  const [a, b, c, d] = await hrefs()
  await button('Pictures').tap()
  await button('Photo 2').tap()
  await button('Swap').tap()
  await page.touchscreen.tap(...at([0.27, 0.27]))
  expect(await mode()).toBe('Pictures')
  expect(await hrefs()).toEqual([b, a, c, d])
  await button('Undo').tap()

  // A waiting photo
  await button('Frames').tap()
  await button('Layout').tap()
  await button('1 photo, layout 1').tap()
  await button('Waiting photo 1').tap()
  await page.touchscreen.tap(...at([0.27, 0.27]))
  expect(await mode()).toBe('Frames')
  expect(await hrefs()).toEqual([b])
  await page.touchscreen.tap(...at([0.27, 0.27]))
  expect([await mode(), await selected()]).toEqual(['Stickers', 'Balloon'])
  expect(page.problems).toEqual([])
  await context.close()
})

test('a drag that starts on a sticker never counts as a tap', async () => {
  const { context, page, cdp, button, at, mode } = await openWith([0.25, 0.25], [0.5, 0.75])
  const viewBox = () => page.locator('.stage svg svg').first().getAttribute('viewBox')
  const before = await viewBox()
  for (const from of ['Pictures', 'Frames', 'Text']) {
    await button(from).tap()
    await touch(page, cdp, [[at([0.25, 0.25]), at([0.25, 0.35])]], { hold: 200 })
    await page.waitForTimeout(100)
    expect(await mode(), from).toBe(from)
    expect(await page.locator('.selection').count(), from).toBe(0)
  }
  expect(await viewBox()).not.toBe(before)
  await context.close()
})
