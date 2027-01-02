import { afterAll, beforeAll, expect, test } from 'vitest'
import { onScreen, openCollage, savedPicture, wrongPixels } from './collage.js'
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

// Each shape gets other patterns, and every pattern is in at least two shapes.
test.each(SHAPES.map((shape, index) => [shape, index]))(
  'the saved picture matches the screen in %s: patterns and photo',
  async (shape, index) => {
    // Polaroids show the most of what lies behind them.
    const { context, page, button } = await openCollage(browser, photos.slice(0, 4), { scale: 3, layout: 'Layout 6' })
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
