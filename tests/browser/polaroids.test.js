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

async function openPolaroids() {
  const phone = await newPhone(browser)
  const { page } = phone
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page.goto(REAL)
  await pick(page, button('Pick photos'), photos)
  await button('Layout 6').tap()
  await button('Share').waitFor()
  await button('Frames').tap()
  const canvas = await page.locator('.stage svg').first().boundingBox()
  /** All Polaroids from the back to the front: centre and width in pixels, angle in degrees. */
  const polaroids = () =>
    page.evaluate(() => {
      const svg = document.querySelector('.stage svg')
      const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width
      return [...svg.querySelectorAll('g[transform]')].map((group) => {
        const [angle, x, y] = group.getAttribute('transform').match(/-?[\d.]+(e-?\d+)?/g).map(Number)
        const width = group.querySelector('rect').getAttribute('width') * scale
        return { angle, x: x * scale, y: y * scale, width, photo: group.querySelector('image')?.getAttribute('href') }
      })
    })
  const at = ({ x, y }) => [canvas.x + x, canvas.y + y]
  return { ...phone, button, canvas, polaroids, at }
}

test('one finger moves, and no Polaroid can leave the canvas', async () => {
  const { context, page, cdp, button, canvas, polaroids, at } = await openPolaroids()
  const before = await polaroids()
  const [x, y] = at(before[0])
  await touch(page, cdp, [[[x, y], [x + 50, y + 40]]], { steps: 30 })
  const moved = (await polaroids()).at(-1)
  expect(moved.photo).toBe(before[0].photo)
  expect(Math.abs(moved.x - before[0].x - 50)).toBeLessThan(8)
  expect(Math.abs(moved.y - before[0].y - 40)).toBeLessThan(8)
  expect([moved.angle, moved.width]).toEqual([before[0].angle, before[0].width])
  await button('Undo').tap()
  expect(await polaroids()).toEqual(before)
  expect(await button('Undo').isDisabled()).toBe(true)

  for (const [toX, toY] of [[0, 0], [389, 843]]) {
    const last = (await polaroids()).at(-1)
    await touch(page, cdp, [[at(last), [toX, toY]]], { hold: 200 })
  }
  for (const { x, y } of await polaroids()) {
    expect(x).toBeGreaterThanOrEqual(0)
    expect(x).toBeLessThanOrEqual(canvas.width + 0.1)
    expect(y).toBeGreaterThanOrEqual(0)
    expect(y).toBeLessThanOrEqual(canvas.height + 0.1)
  }
  // The buttons below are not covered by a Polaroid that hangs over the edge.
  await button('Pictures').tap()
  expect(await button('Pictures').getAttribute('aria-pressed')).toBe('true')
  expect(page.problems).toEqual([])
  await context.close()
})

test('two fingers work anywhere for the selected Polaroid, and it clicks to straight', async () => {
  const { context, page, cdp, button, polaroids, at } = await openPolaroids()
  const before = await polaroids()
  await page.touchscreen.tap(...at(before[0]))
  const handle = page.locator('.handle')
  await handle.waitFor()

  // Far away from it, above another Polaroid: both fingers go apart.
  const [x, y] = at(before[3])
  await touch(page, cdp, [[[x - 20, y], [x - 30, y]], [[x + 20, y], [x + 30, y]]], { steps: 20 })
  let now = (await polaroids()).find(({ photo }) => photo === before[0].photo)
  expect(now.width / before[0].width).toBeGreaterThan(1.3)
  expect(Math.hypot(now.x - before[0].x, now.y - before[0].y)).toBeLessThan(2)
  expect((await polaroids()).find(({ photo }) => photo === before[3].photo)).toEqual(before[3])
  await button('Undo').tap()

  // Turned around its middle, from -6 to somewhere close to 0
  const turned = (degrees, radius = 40) => {
    const [cx, cy] = at(before[0])
    const radians = (degrees * Math.PI) / 180
    const [dx, dy] = [Math.cos(radians) * radius, Math.sin(radians) * radius]
    return [[cx - dx, cy - dy], [cx + dx, cy + dy]]
  }
  const turnBy = async (degrees) => {
    const [from, to] = [turned(0), turned(degrees)]
    await touch(page, cdp, [[from[0], to[0]], [from[1], to[1]]], { steps: 60 })
    now = (await polaroids()).find(({ photo }) => photo === before[0].photo)
  }
  await turnBy(15)
  expect(now.angle).toBe(0)
  await button('Undo').tap()
  await turnBy(40)
  expect(now.angle).toBeGreaterThan(20)

  // The corner handle with one finger
  const size = now.width
  const [hx, hy] = await middleOf(handle)
  const [cx, cy] = at(now)
  await touch(page, cdp, [[[hx, hy], [cx + (hx - cx) * 1.3, cy + (hy - cy) * 1.3]]])
  const larger = (await polaroids()).find(({ photo }) => photo === before[0].photo)
  expect(larger.width / size).toBeCloseTo(1.3, 1)
  expect(larger.angle).toBeCloseTo(now.angle, 0)
  expect(page.problems).toEqual([])
  await context.close()
})

test('tapping brings to the front, and photos can still be changed', async () => {
  const { context, page, cdp, button, polaroids, at } = await openPolaroids()
  const before = await polaroids()
  // Large enough to lie on top of the others
  const [x, y] = at(before[3])
  await touch(page, cdp, [[[x - 20, y], [x - 50, y - 30]], [[x + 20, y], [x + 50, y - 30]]], { hold: 200 })
  expect((await polaroids()).at(-1).photo).toBe(before[3].photo)
  await page.touchscreen.tap(...at({ x: before[0].x - 20, y: before[0].y - 20 }))
  expect((await polaroids()).at(-1).photo).toBe(before[0].photo)
  await button('Undo').tap()
  expect((await polaroids()).at(-1).photo).toBe(before[3].photo)

  // There are no lines, so there are no borders to change.
  expect(await button('Borders').count()).toBe(0)
  await button('Colour').tap()
  await button('Kite red').tap()

  await button('Pictures').tap()
  await page.touchscreen.tap(...at({ x: before[0].x - 20, y: before[0].y - 20 }))
  await button('Remove').tap()
  expect(await page.locator('.stage image').count()).toBe(3)
  await button('Add a photo').waitFor()

  // Back to a grid and here again with undo, also with a Polaroid selected
  await button('Frames').tap()
  await page.touchscreen.tap(...at(before[3]))
  await button('4 photos, layout 1').tap()
  expect(await polaroids()).toEqual([])
  await button('Undo').tap()
  expect((await polaroids()).length).toBe(4)
  await button('Redo').tap()
  expect(page.problems).toEqual([])
  await context.close()
})

test('empty Polaroids are sorted in Frames without the photo menu, and filled in Pictures', async () => {
  const phone = await newPhone(browser, { scale: 2 })
  const { context, page, cdp } = phone
  const button = (name) => page.getByRole('button', { name, exact: true })
  let menus = 0
  page.on('filechooser', () => menus++)
  await page.goto(REAL)
  await button('Pick a layout').tap()
  await button('3 photos').tap()
  await page.getByRole('button', { name: /^Layout/ }).last().tap()
  const plus = page.locator('.stage .slot svg')
  expect(await plus.count()).toBe(3)

  await button('Frames').tap()
  expect(await plus.count()).toBe(0)
  const place = button('Empty place 1')
  const [x, y] = await middleOf(place)
  // On top of the second one, so that there is an order to see
  const [x2, y2] = await middleOf(button('Empty place 2'))
  await touch(page, cdp, [[[x, y], [(x + x2) / 2, (y + y2) / 2]]], { hold: 200 })
  const order = () => page.locator('.stage .slot').evaluateAll((all) => all.map((one) => Number(one.style.zIndex)))
  expect((await order())[0]).toBe(2)
  await page.touchscreen.tap(x2 + (x2 - x) / 3, y2 + (y2 - y) / 3)
  expect((await order())[1]).toBe(2)
  expect(await button('Empty place 2').getAttribute('aria-pressed')).toBe('true')
  await page.locator('.handle').waitFor()
  await page.waitForTimeout(300)
  expect(menus).toBe(0)

  await button('Pictures').tap()
  expect(await plus.count()).toBe(3)
  await pick(page, button('Add a photo').nth(2), photos.slice(0, 3))
  await expect.poll(() => page.locator('.stage image').count()).toBe(3)

  // A waiting photo goes into an empty Polaroid in Frames too.
  await button('Frames').tap()
  await page.getByRole('button', { name: /^2 photos, layout/ }).last().tap()
  await button('Pictures').tap()
  await button('Photo 1').tap()
  await button('Remove').tap()
  await button('Frames').tap()
  await button('Waiting photo 1').tap()
  await button('Add a photo').tap()
  await expect.poll(() => page.locator('.stage image').count()).toBe(2)
  expect(menus).toBe(1)

  // Grids stay as they are: the plus and the tap work in Frames.
  await page.getByRole('button', { name: /^4 photos, layout 1/ }).tap()
  expect(await plus.count()).toBe(2)
  await pick(page, button('Add a photo').first(), photos.slice(3, 4))
  await expect.poll(() => page.locator('.stage image').count()).toBe(3)
  expect(page.problems).toEqual([])
  await context.close()
})
