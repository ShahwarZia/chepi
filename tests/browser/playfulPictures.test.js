import { afterAll, beforeAll, expect, test } from 'vitest'
import { difference, onScreen, openCollage, savedPicture, wrongPixels } from './collage.js'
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

const BORDERS = {
  thin: { Between: 5, Outside: 5, Corners: 0 },
  wide: { Between: 60, Outside: 60, Corners: 0 },
  none: { Between: 0, Outside: 0, Corners: 0 },
  round: { Between: 20, Outside: 30, Corners: 100 },
}

/** The number of photos and each layout that is compared with them, with the borders it gets. */
const COMPARED = [
  ['1:1', 5, [['diamond', 4, 'thin'], ['circle', 5, 'wide'], ['heart', 6, 'round'], ['slanted', 7, 'none'], ['wheel', 8, 'round']]],
  ['4:5', 7, [['diamond', 3, 'round'], ['circle', 4, 'none'], ['heart', 5, 'thin'], ['slanted', 6, 'wide'], ['wheel', 7, 'none']]],
  ['9:16', 3, [['diamond', 5, 'wide'], ['circle', 6, 'round'], ['heart', 7, 'none'], ['slanted', 8, 'round'], ['wheel', 9, 'thin']]],
  ['2:3', 9, [['diamond', 3, 'none'], ['circle', 4, 'thin'], ['heart', 5, 'wide'], ['slanted', 6, 'round']]],
  ['3:2', 5, [['diamond', 4, 'round'], ['circle', 5, 'round'], ['heart', 6, 'wide'], ['slanted', 7, 'thin'], ['wheel', 8, 'wide']]],
]

test.each(COMPARED)('the saved picture matches the screen in %s with %i photos', async (shape, count, layouts) => {
  const { context, page, cdp, button } = await openCollage(browser, photos.slice(0, count), { scale: 2, layout: `Layout ${layouts[0][1]}` })
  await button('Frames').tap()
  await button('Shape').tap()
  await button(shape).tap()
  await button('Colour').tap()
  await button('Kite red').tap()
  let last = null
  for (const [name, layout, borders] of layouts) {
    await button('Frames').tap()
    await button('Layout').tap()
    await button(`${count} photos, layout ${layout}`).tap()
    await button('Borders').tap()
    for (const [part, value] of Object.entries(BORDERS[borders])) {
      await page.getByRole('slider', { name: part }).fill(String(value))
    }
    // Not only as it starts
    const from = await middleOf(page.locator('.round-handle').first())
    await touch(page, cdp, [[from, [from[0] + 24, from[1] + 10]]], { hold: 120 })
    await button('Pictures').tap()
    await page.waitForTimeout(200)
    const screen = await onScreen(page)
    await button('Share').tap()
    const saved = await savedPicture(page)
    await button('Back to editing').tap()
    const [same, wrong] = [await difference(page, screen, saved), await wrongPixels(page, screen, saved)]
    console.log(`${shape}, ${name}, ${borders}: ${same.toFixed(2)}, ${wrong.toFixed(2)} percent`)
    expect(same, name).toBeLessThan(2)
    expect(wrong, name).toBeLessThan(0.3)
    // Shows that the comparison would notice another layout.
    if (last) expect(await wrongPixels(page, last, saved), name).toBeGreaterThan(2)
    last = screen
  }
  expect(page.problems).toEqual([])
  await context.close()
})

test('without space between the photos the background does not shine through', async () => {
  const blue = await (async () => {
    const page = await browser.newPage()
    const base64 = await page.evaluate(async () => {
      const canvas = new OffscreenCanvas(800, 1000)
      const context = canvas.getContext('2d')
      context.fillStyle = '#000080'
      context.fillRect(0, 0, 800, 1000)
      return new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer()).toBase64()
    })
    await page.close()
    return Array.from({ length: 5 }, (_, index) => ({
      name: `${index}.png`,
      mimeType: 'image/png',
      buffer: Buffer.from(base64, 'base64'),
    }))
  })()
  const { context, page, cdp, button } = await openCollage(browser, blue, { scale: 3, layout: 'Layout 4' })
  const brightest = (base64, [x, y, width, height]) =>
    page.evaluate(
      async ([base64, x, y, width, height]) => {
        const bitmap = await createImageBitmap(new Blob([Uint8Array.fromBase64(base64)]))
        const context = new OffscreenCanvas(width, height).getContext('2d')
        context.drawImage(bitmap, -x, -y)
        const { data } = context.getImageData(0, 0, width, height)
        return data.reduce((most, value, index) => (index % 4 === 0 ? Math.max(most, value) : most), 0)
      },
      [base64, x, y, width, height],
    )
  for (const layout of [4, 5, 6, 7, 8]) {
    await button('Frames').tap()
    await button('Layout').tap()
    await button(`5 photos, layout ${layout}`).tap()
    await button('Borders').tap()
    for (const part of ['Between', 'Outside']) await page.getByRole('slider', { name: part }).fill('0')
    const from = await middleOf(page.locator('.round-handle').first())
    await touch(page, cdp, [[from, [from[0] + 23.3, from[1] + 11.7]]], { hold: 120 })
    await button('Pictures').tap()
    const { base64, box } = await onScreen(page)
    const inner = [box[0] + 6, box[1] + 6, box[2] - 12, box[3] - 12].map(Math.round)
    // The photos have no red at all, the white background is full of it.
    expect(await brightest(base64, inner), `layout ${layout} on the screen`).toBeLessThan(12)
    await button('Share').tap()
    const saved = await savedPicture(page)
    expect(await brightest(saved.base64, [6, 6, saved.width - 12, saved.height - 12]), `layout ${layout} saved`).toBeLessThan(30)
    await button('Back to editing').tap()
  }
  await context.close()
})
