import { afterAll, beforeAll, expect, test } from 'vitest'
import { touch } from './gestures.js'
import { launch, newPhone, REAL } from './phone.js'
import { pick, samplePhotos } from './samples.js'

let browser
let photos
beforeAll(async () => {
  browser = await launch()
  photos = await samplePhotos(browser, 4)
})
afterAll(() => browser.close())

async function openFrames(layout) {
  const phone = await newPhone(browser)
  const { page, cdp } = phone
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page.goto(REAL)
  await pick(page, button('Pick photos'), photos)
  await button(layout).tap()
  await button('Save').waitFor()
  await button('Frames').tap()
  await page.getByText('Drag a line to change the sizes.').waitFor()
  /** The places of the photos on the screen, in pixels from the corner of the collage. */
  const places = () =>
    page.evaluate(() => {
      const svg = document.querySelector('.stage svg')
      const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width
      return [...svg.querySelectorAll('svg')].map((place) => {
        const [x, y, width, height] = ['x', 'y', 'width', 'height'].map((name) => place.getAttribute(name) * scale)
        return { left: x, top: y, right: x + width, bottom: y + height }
      })
    })
  const frame = await page.locator('.stage svg').first().boundingBox()
  /** Drags from one point of the collage to another. The first 6 px only decide that it is a drag. */
  const drag = (from, to, options) => {
    const point = ([x, y]) => [frame.x + x, frame.y + y]
    return touch(page, cdp, [[point(from), point(to)]], options)
  }
  return { ...phone, button, places, drag }
}

const middleBetween = (a, b) => (a + b) / 2

test('a line changes only its row, the line between rows changes all', async () => {
  const { context, page, places, drag, button } = await openFrames('Layout 1')
  const before = await places()
  const upright = middleBetween(before[0].right, before[1].left)

  // Taken anywhere along the line, not only at the handle
  await drag([upright, before[0].top + 20], [upright + 60, before[0].top + 20], { steps: 30 })
  const wider = await places()
  expect(wider[0].right).toBeGreaterThan(before[0].right + 50)
  expect(wider[1].left - wider[0].right).toBeCloseTo(before[1].left - before[0].right, 1)
  expect(wider.slice(2)).toEqual(before.slice(2))

  const level = middleBetween(before[0].bottom, before[2].top)
  await drag([upright + 20, level], [upright + 20, level - 70], { steps: 30 })
  const lower = await places()
  expect(lower[0].bottom).toBeLessThan(before[0].bottom - 60)
  expect(lower[1].bottom).toBeCloseTo(lower[0].bottom, 1)
  expect(lower[3].top).toBeCloseTo(lower[2].top, 1)
  expect(lower[2].bottom).toBeCloseTo(before[2].bottom, 1)

  await button('Undo').tap()
  expect(await places()).toEqual(wider)
  await button('Undo').tap()
  expect(await places()).toEqual(before)
  expect(await button('Undo').isDisabled()).toBe(true)

  // No photo gets smaller than 15 percent of the short side.
  await drag([upright, before[0].top + 20], [0, before[0].top + 20])
  const [smallest] = await places()
  expect((smallest.right - smallest.left) / 336).toBeCloseTo(0.15, 2)
  expect(page.problems).toEqual([])
  await context.close()
})

test('a line snaps within 5 px and shows a guide, a larger gap stays', async () => {
  const { context, page, cdp, places, drag } = await openFrames('Layout 1')
  const start = await places()
  const upper = middleBetween(start[0].right, start[1].left)
  const y = start[2].top + 60
  await drag([upper, y], [upper + 60, y], { steps: 30 })
  const line = async () => {
    const now = await places()
    return middleBetween(now[2].right, now[3].left)
  }

  // Slowly back until the guide appears: the gap before that was at most 5 px.
  const frame = await page.locator('.stage svg').first().boundingBox()
  const from = await line()
  const send = (type, x) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: frame.x + x, y: frame.y + y }],
    })
  await send('touchStart', from)
  const gaps = []
  let guideAt = null
  for (let x = from - 1; x > upper - 2 && guideAt === null; x--) {
    await send('touchMove', x)
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)))
    if ((await page.locator('.guide').count()) > 0) guideAt = await line()
    else gaps.push((await line()) - upper)
  }
  expect(Math.min(...gaps)).toBeGreaterThan(4.99)
  expect(Math.min(...gaps)).toBeLessThan(6.5)
  expect(guideAt).toBeCloseTo(upper, 1)
  await send('touchEnd')
  await expect.poll(() => page.locator('.guide').count()).toBe(0)
  expect(await line()).toBeCloseTo(upper, 1)

  // Snapped lines can be pulled apart again.
  await drag([upper, y], [upper - 40, y], { steps: 30 })
  expect(await line()).toBeLessThan(upper - 30)
  expect((await places())[0]).toEqual(start[0])
  await context.close()
})

test('style: one slider drag is one step, colours, and the limits keep room for the photos', async () => {
  const { context, page, cdp, button, places } = await openFrames('Layout 1')
  const before = await places()
  await button('Style').tap()
  const slider = await page.getByRole('slider', { name: 'Space' }).boundingBox()
  const y = slider.y + slider.height / 2
  const thumb = slider.x + 14 + (slider.width - 28) / 3
  await touch(page, cdp, [[[thumb, y], [slider.x + slider.width, y]]])
  const wide = await places()
  expect((wide[1].left - wide[0].right) / 336).toBeCloseTo(0.06, 2)
  expect(wide[0].left).toBeCloseTo(before[0].left, 1)
  await button('Undo').tap()
  expect(await places()).toEqual(before)
  expect(await button('Undo').isDisabled()).toBe(true)

  const background = () => page.locator('.stage svg > rect').first().getAttribute('fill')
  await button('Colour').tap()
  expect(await button('White').getAttribute('aria-pressed')).toBe('true')
  await button('Kite red').tap()
  expect(await background()).toBe('#b93a58')
  await page.getByLabel('Own colour').fill('#123456')
  expect(await background()).toBe('#123456')
  await button('Undo').tap()
  expect(await background()).toBe('#b93a58')
  await button('Corners').tap()
  await page.getByRole('slider', { name: 'Corners' }).fill('100')
  // What a screen reader says instead of the raw number
  expect(await page.getByRole('slider', { name: 'Corners' }).getAttribute('aria-valuetext')).toBe('10 percent')
  expect(await page.locator('.stage clipPath').count()).toBe(4)

  // The style is there again, even if the app is closed in the same moment.
  await page.reload()
  await button('Today, 4 photos').tap()
  await expect.poll(() => page.locator('.stage clipPath').count()).toBe(4)
  expect(await background()).toBe('#b93a58')
  expect(page.problems).toEqual([])
  await context.close()
})

test('without space between the photos the background does not shine through', async () => {
  const { context, page, cdp } = await newPhone(browser, { scale: 3 })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const blue = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(800, 1000)
    const context = canvas.getContext('2d')
    context.fillStyle = '#000080'
    context.fillRect(0, 0, 800, 1000)
    return new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer()).toBase64()
  })
  const files = [1, 2, 3, 4].map((number) => ({
    name: `${number}.png`,
    mimeType: 'image/png',
    buffer: Buffer.from(blue, 'base64'),
  }))
  await page.goto(REAL)
  await pick(page, button('Pick photos'), files)
  await button('Layout 1').tap()
  await button('Save').waitFor()
  await button('Frames').tap()
  await button('Style').tap()
  for (const part of ['Space', 'Edge']) {
    await button(part).tap()
    await page.getByRole('slider', { name: part }).fill('0')
  }
  await button('Done').tap()
  const frame = await page.locator('.stage svg').first().boundingBox()
  const [x, y] = [frame.x + frame.width / 2, frame.y + frame.height / 2]
  // Odd distances, so that the photos meet somewhere between two pixels
  await touch(page, cdp, [[[x, y - 80], [x + 23.3, y - 80]]], { steps: 20 })
  await touch(page, cdp, [[[x - 90, y], [x - 90, y + 31.37]]], { steps: 20 })
  await button('Pictures').tap()

  const clip = { x: frame.x + 2, y: frame.y + 2, width: frame.width - 4, height: frame.height - 4 }
  const picture = (await page.screenshot({ clip })).toString('base64')
  const brightest = await page.evaluate(async (picture) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.fromBase64(picture)]))
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
    context.drawImage(bitmap, 0, 0)
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height)
    return data.reduce((most, value, index) => (index % 4 === 0 ? Math.max(most, value) : most), 0)
  }, picture)
  // The photos have no red at all, the white background is full of it.
  expect(brightest).toBeLessThan(12)
  await context.close()
})
