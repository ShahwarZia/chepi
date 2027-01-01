import { afterAll, beforeAll, expect, test } from 'vitest'
import { middleOf, touch } from './gestures.js'
import { launch, newPhone, REAL } from './phone.js'
import { pick, samplePhotos } from './samples.js'

let browser
let photos
beforeAll(async () => {
  browser = await launch()
  photos = await samplePhotos(browser, 4)
})
afterAll(() => browser.close())

async function openCollage() {
  const phone = await newPhone(browser)
  const { page } = phone
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page.goto(REAL)
  await pick(page, button('Pick photos'), photos.slice(0, 3))
  await button('Layout 2').tap()
  await expect.poll(() => page.locator('.stage image').count()).toBe(3)
  /** What is visible: the shape, and the photo and its visible part in every place. */
  const state = () =>
    page.evaluate(() => {
      const svg = document.querySelector('.stage svg')
      const places = [...svg.children].slice(1).map((place) => [
        ['x', 'y', 'width', 'height', 'viewBox']
          .map((name) => (place.querySelector('svg') ?? place).getAttribute(name))
          .join(' '),
        place.querySelector('image')?.getAttribute('href') ?? null,
      ])
      return JSON.stringify([svg.getAttribute('viewBox'), places])
    })
  const viewBox = async (slot) =>
    (await page.locator('.stage svg svg').nth(slot).getAttribute('viewBox')).split(' ').map(Number)
  return { ...phone, button, state, viewBox }
}

test('one finger moves, two fingers zoom up to 4x, and the page stays still', async () => {
  const { context, page, cdp, button, viewBox } = await openCollage()
  const [x, y] = await middleOf(button('Photo 1'))
  const before = await viewBox(0)

  // The photo is upright and the slot is wide, so without zoom it only moves up and down.
  await touch(page, cdp, [[[x, y], [x + 60, y - 40]]])
  const moved = await viewBox(0)
  expect(moved[0]).toBe(before[0])
  expect(moved[1]).toBeGreaterThan(before[1])
  expect(await button('Photo 1').getAttribute('aria-pressed')).toBe('true')
  await page.getByText('Drag the photo to move it.').waitFor()

  await touch(page, cdp, [[[x - 10, y], [x - 150, y]], [[x + 10, y], [x + 150, y]]])
  const zoomed = await viewBox(0)
  expect(zoomed[2] / before[2]).toBeCloseTo(0.25, 5)
  await touch(page, cdp, [[[x, y], [x + 60, y]]])
  expect((await viewBox(0))[0]).toBeLessThan(zoomed[0])
  await touch(page, cdp, [[[x - 150, y], [x - 5, y]], [[x + 150, y], [x + 5, y]]])
  expect((await viewBox(0))[2]).toBeCloseTo(before[2], 5)

  // Fingers anywhere, also outside the collage, never scroll or zoom the page.
  await touch(page, cdp, [[[100, 300], [40, 120]], [[200, 640], [380, 800]]])
  await touch(page, cdp, [[[195, 110], [195, 600]]])
  const still = await page.evaluate(() => [visualViewport.scale, visualViewport.pageTop, scrollY, scrollX])
  expect(still).toEqual([1, 0, 0, 0])
  expect(page.problems).toEqual([])
  await context.close()
})

test('a photo stays under the finger', async () => {
  const { context, page, cdp, button, viewBox } = await openCollage()
  const box = await button('Photo 1').boundingBox()
  const [x, y] = await middleOf(button('Photo 1'))
  const before = await viewBox(0)
  await touch(page, cdp, [[[x, y], [x, y + 30]]], { steps: 30 })
  const after = await viewBox(0)
  const movedOnScreen = ((before[1] - after[1]) / after[3]) * box.height
  // The first pixels decide whether it is a tap or a drag.
  expect(movedOnScreen).toBeGreaterThan(22)
  expect(movedOnScreen).toBeLessThanOrEqual(30)
  await context.close()
})

test('every change can be undone and redone, and one drag is one step', async () => {
  const { context, page, cdp, button, state } = await openCollage()
  const states = [await state()]
  const step = async (action) => {
    await action()
    await expect.poll(state).not.toBe(states.at(-1))
    states.push(await state())
  }
  const [x, y] = await middleOf(button('Photo 1'))

  await step(() => touch(page, cdp, [[[x, y], [x, y - 50]]]))
  await step(() => touch(page, cdp, [[[x - 20, y], [x - 60, y]], [[x + 20, y], [x + 60, y]]]))
  await step(async () => {
    await button('Photo 2').tap()
    await button('Swap').tap()
    await page.getByText('Tap the photo to swap with.').waitFor()
    await button('Photo 3').tap()
  })
  await step(() => button('Remove').tap())
  await step(() => pick(page, button('Add a photo'), [photos[3]]))
  await step(async () => {
    await button('Photo 1').tap()
    await pick(page, button('Replace'), [photos[1]])
  })
  await button('Frames').tap()
  await button('Shape').tap()
  await step(() => button('9:16').tap())
  await button('Done').tap()
  await button('Layout').tap()
  await step(() => button('Layout 1').tap())

  for (const expected of states.slice(0, -1).reverse()) {
    await button('Undo').tap()
    expect(await state()).toBe(expected)
  }
  expect(await button('Undo').isDisabled()).toBe(true)
  for (const expected of states.slice(1)) {
    await button('Redo').tap()
    expect(await state()).toBe(expected)
  }
  expect(await button('Redo').isDisabled()).toBe(true)
  expect(page.problems).toEqual([])
  await context.close()
})

test('swap can be cancelled, and only Pictures mode moves photos', async () => {
  const { context, page, cdp, button, state } = await openCollage()
  const before = await state()
  await button('Photo 1').tap()
  await button('Swap').tap()
  await button('Swap').tap()
  await button('Photo 2').tap()
  expect(await state()).toBe(before)
  expect(await button('Photo 2').getAttribute('aria-pressed')).toBe('true')

  const [x, y] = await middleOf(button('Photo 1'))
  await button('Frames').tap()
  await touch(page, cdp, [[[x, y], [x, y - 60]]])
  expect(await state()).toBe(before)
  await context.close()
})
