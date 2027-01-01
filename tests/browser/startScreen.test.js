import { afterAll, beforeAll, expect, test } from 'vitest'
import { openCollage } from './collage.js'
import { launch } from './phone.js'
import { pick, samplePhotos } from './samples.js'

let browser
let photos
beforeAll(async () => {
  browser = await launch()
  photos = await samplePhotos(browser, 2)
})
afterAll(() => browser.close())

test('older collages stand side by side, each card as wide as its picture', async () => {
  const shapes = { '1:1': 1, '9:16': 9 / 16, '3:2': 3 / 2, '4:5': 4 / 5 }
  const { context, page, button } = await openCollage(browser, photos, { scale: 2 })
  for (const [index, shape] of Object.keys(shapes).entries()) {
    if (index > 0) {
      await pick(page, button('Pick photos'), photos)
      await button('Layout 1').tap()
      await button('Share').waitFor()
    }
    await button('Frames').tap()
    if (shape !== '4:5') {
      await button('Shape').tap()
      await button(shape).tap()
    }
    // Every second one with a pattern
    if (index % 2) {
      await button('Pattern').tap()
      await button('Dots').tap()
    }
    await button('Back to my collages').tap()
    await button('Pick photos').waitFor()
  }
  const cards = page.locator('article:not(.large)')
  await expect.poll(() => cards.count()).toBe(3)
  // Safari on the iPhone does not use the ratio for the width of a card, and made every card 300 px wide.
  await page.addStyleTag({ content: '.picture { aspect-ratio: auto !important }' })
  const boxes = await cards.evaluateAll((all) =>
    all.map((card) => {
      const [outer, picture] = [card, card.querySelector('.picture')].map((one) => one.getBoundingClientRect())
      const svgs = [...card.querySelectorAll('.picture svg')].filter((svg) => svg.parentElement.matches('.picture'))
      return {
        left: outer.left,
        right: outer.right,
        width: outer.width,
        picture: [picture.width, picture.height],
        layers: svgs.map((svg) => [svg.getBoundingClientRect().width, svg.getBoundingClientRect().height]),
      }
    }),
  )
  // The newest one is large, the others follow from new to old.
  const ratios = [shapes['3:2'], shapes['9:16'], shapes['1:1']]
  for (const [index, { width, picture, layers }] of boxes.entries()) {
    for (const [w, h] of [picture, ...layers]) {
      expect(h).toBeCloseTo(136, 0)
      expect(w).toBeCloseTo(136 * ratios[index], 0)
    }
    // A narrow picture still has room for its date and the menu.
    expect(width, `card ${index}`).toBeLessThan(Math.max(picture[0], 110) + 1)
  }
  const gaps = boxes.slice(1).map(({ left }, index) => left - boxes[index].right)
  expect(new Set(gaps.map(Math.round)).size).toBe(1)
  expect(page.problems).toEqual([])
  await context.close()
})
