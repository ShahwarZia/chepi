import { afterAll, beforeAll, expect, test } from 'vitest'
import { onScreen, openCollage, savedPicture } from './collage.js'
import { launch } from './phone.js'
import { pick, samplePhotos } from './samples.js'

const PATTERNS = ['Dots', 'Stripes', 'Checks', 'Squared paper', 'Scales', 'Confetti', 'Hearts', 'Stars']
const SHAPES = ['1:1', '4:5', '9:16', '2:3', '3:2']

let browser
let photos
beforeAll(async () => {
  browser = await launch()
  photos = await samplePhotos(browser, 5)
})
afterAll(() => browser.close())

/**
 * How many percent of the pixels are clearly different, in the size of the screen. The average difference
 * says too little here: thin lines are always blurred differently, and hearts and stars are almost equal.
 */
function wrongPixels(page, screen, saved) {
  return page.evaluate(
    async ([{ base64, box }, saved]) => {
      const [x, y, width, height] = box.map(Math.round)
      const pixels = async (base64, draw) => {
        const context = new OffscreenCanvas(width, height).getContext('2d')
        context.imageSmoothingQuality = 'high'
        draw(context, await createImageBitmap(new Blob([Uint8Array.fromBase64(base64)])))
        return context.getImageData(0, 0, width, height).data
      }
      const wanted = await pixels(saved.base64, (context, bitmap) => context.drawImage(bitmap, 0, 0, width, height))
      const results = []
      // Chrome moves a collage by up to one pixel if its edge lies between two pixels.
      for (const [left, top] of [0, -1, 1].flatMap((left) => [0, -1, 1].map((top) => [left, top]))) {
        const found = await pixels(base64, (context, bitmap) => context.drawImage(bitmap, -x - left, -y - top))
        let wrong = 0
        for (let i = 0; i < found.length; i += 4) {
          const sum = [0, 1, 2].reduce((sum, color) => sum + Math.abs(found[i + color] - wanted[i + color]), 0)
          if (sum / 3 > 90) wrong++
        }
        results.push((wrong / (width * height)) * 100)
      }
      return Math.min(...results)
    },
    [screen, saved],
  )
}

// Each shape gets other patterns, and every pattern is in at least two shapes.
test.each(SHAPES.map((shape, index) => [shape, index]))(
  'the saved picture matches the screen in %s: patterns and photo',
  async (shape, index) => {
    // Polaroids show the most of what lies behind them.
    const { context, page, button } = await openCollage(browser, photos.slice(0, 4), { scale: 3, layout: 'Layout 4' })
    await button('Frames').tap()
    await button('Shape').tap()
    await button(shape).tap()
    await button('Colour').tap()
    await button('Night blue').tap()
    await button('Pattern').tap()
    const compared = [0, 1, 2, 3].map((step) => PATTERNS[(index * 3 + step) % PATTERNS.length])
    const screens = []
    const saved = []
    for (const pattern of [...compared, 'Own photo']) {
      if (pattern === 'Own photo') {
        await pick(page, button(pattern), [photos[4]])
        await page.locator('.background image').waitFor({ state: 'attached' })
      } else await button(pattern).tap()
      await button('Pictures').tap()
      await page.waitForTimeout(300)
      screens.push(await onScreen(page))
      await button('Share').tap()
      saved.push(await savedPicture(page))
      await button('Back to editing').tap()
      await button('Frames').tap()
      await button('Pattern').tap()
    }
    for (const [number, screen] of screens.entries()) {
      const name = `${compared[number] ?? 'photo'} in ${shape}`
      // At most 0.3 was measured here, and at least 2 for the two most similar patterns.
      expect(await wrongPixels(page, screen, saved[number]), name).toBeLessThan(0.5)
      expect(await wrongPixels(page, screen, saved[(number + 1) % saved.length]), name).toBeGreaterThan(1)
    }
    expect(page.problems).toEqual([])
    await context.close()
  },
)
