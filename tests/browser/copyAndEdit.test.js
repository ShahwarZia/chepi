import { afterAll, beforeAll, expect, test } from 'vitest'
import { openCollage } from './collage.js'
import { middleOf, moveBy, touch } from './gestures.js'
import { launch } from './phone.js'
import { samplePhotos } from './samples.js'

let browser
let photos
beforeAll(async () => {
  browser = await launch()
  photos = await samplePhotos(browser, 1)
})
afterAll(() => browser.close())

async function open() {
  const phone = await openCollage(browser, photos)
  const { page, cdp, button } = phone
  const canvas = await page.locator('.stage svg').first().boundingBox()
  /** Moves what is selected, so that its middle lies at this place, in fractions of the canvas. */
  const moveTo = async (x, y) => {
    const from = await middleOf(page.locator('.sticker[aria-pressed="true"]'))
    const way = [canvas.x + x * canvas.width - from[0], canvas.y + y * canvas.height - from[1]]
    // Two fingers work everywhere, also next to a small sticker.
    const fingers = [-50, 50].map((side) => [195 + side - way[0] / 2, 330 - way[1] / 2])
    await moveBy(page, cdp, fingers, way)
  }
  const write = async (text) => {
    await button('Text').tap()
    await button('Add text').tap()
    await page.locator('.bar.ready').waitFor()
    await page.getByRole('textbox', { name: 'Your text' }).fill(text)
    await button('Done').tap()
    await page.locator('.bar.ready').waitFor({ state: 'detached' })
    await page.waitForTimeout(100)
  }
  const resize = async (scale, degrees) => {
    const radians = (degrees * Math.PI) / 180
    const turn = (x) => [195 + x * scale * Math.cos(radians), 300 + x * scale * Math.sin(radians)]
    const reach = scale > 1 ? 50 : 100
    await touch(page, cdp, [[[195 - reach, 300], turn(-reach)], [[195 + reach, 300], turn(reach)]], { steps: 30, hold: 150 })
  }
  return { ...phone, canvas, moveTo, write, resize }
}

const placed = (page) =>
  page.locator('.stage .sticker').evaluateAll((all) =>
    all.map((one) => ({
      name: one.getAttribute('aria-label'),
      left: Number.parseFloat(one.style.left),
      top: Number.parseFloat(one.style.top),
      width: one.style.width,
      height: one.style.height,
      turn: one.style.transform,
    })),
  )

/** The touch areas: their middle, and which ones can really be touched there. */
const handles = (page) =>
  page.locator('.selection .handle').evaluateAll((all) =>
    all.map((one) => {
      const { x, y, width, height } = one.getBoundingClientRect()
      const middle = { x: x + width / 2, y: y + height / 2 }
      const touched = document.elementFromPoint(middle.x, middle.y)
      return { name: one.getAttribute('aria-label') ?? 'turn', ...middle, reachable: one.contains(touched) }
    }),
  )

test('copy: beside the first one, selected, at the front, one undo step', async () => {
  const { context, page, button } = await open()
  await button('Stickers').tap()
  await button('Love').tap()
  await button('Red heart').tap()
  for (let copy = 0; copy < 4; copy++) await button('Copy sticker').tap()
  const five = await placed(page)
  expect(five).toHaveLength(5)
  for (const one of five) expect(one).toMatchObject({ name: 'Red heart', width: five[0].width, turn: five[0].turn })
  expect(new Set(five.map(({ left, top }) => `${Math.round(left)} ${Math.round(top)}`)).size).toBe(5)
  expect(await page.locator('.stage .sticker').last().getAttribute('aria-pressed')).toBe('true')
  // The copy is the one that is deleted now.
  await button('Delete sticker').tap()
  expect(await placed(page)).toEqual(five.slice(0, 4))
  await button('Undo').tap()
  await button('Undo').tap()
  expect(await placed(page)).toEqual(five.slice(0, 4))
  await button('Redo').tap()
  expect(await placed(page)).toEqual(five)
  expect(page.problems).toEqual([])
  await context.close()
})

test('the pencil opens the field like the second tap, and the copy of a text has its look', async () => {
  const { context, page, button, write } = await open()
  await write('Hello')
  await button('Colour').tap()
  await button('Kite red').tap()
  await button('Edit text').tap()
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('TEXTAREA')
  const field = page.getByRole('textbox', { name: 'Your text' })
  expect(await field.inputValue()).toBe('Hello')
  await page.locator('.bar.ready').waitFor()
  await field.fill('Hello you')
  await button('Done').tap()
  await page.locator('.bar.ready').waitFor({ state: 'detached' })
  await button('Copy text').tap()
  const texts = await placed(page)
  expect(texts.map(({ name }) => name)).toEqual(['Hello you', 'Hello you'])
  const look = (one) => one.replace(/ (x|y|data-v-\w+)="[^"]*"/g, '')
  const [first, second] = await page.locator('.stage g.text').evaluateAll((all) => all.map((one) => one.innerHTML))
  expect(look(second)).toBe(look(first))
  expect(second).not.toBe(first)
  // Another font for the copy does not change the first one.
  await button('Font').tap()
  await button('Lobster').tap()
  await expect.poll(() => page.locator('.stage g.text').last().innerHTML()).toContain('Lobster')
  expect(await page.locator('.stage g.text').first().innerHTML()).toBe(first)
  expect(page.problems).toEqual([])
  await context.close()
})

const PLACES = [[0.5, 0.5], [0, 0.5], [1, 0.5], [0.5, 0], [0.5, 1], [0, 0], [1, 1], [0.08, 0.93], [0.9, 0.2]]

test.each([
  ['a small sticker', 0.3, 0],
  ['a turned sticker', 1.2, 40],
  ['a large sticker', 3, 0],
  ['a small text', 0.5, 0],
  ['a turned text', 1, 70],
  ['a wide text', 1.5, 0],
])('the buttons of %s never overlap and can be touched, at every edge', async (name, scale, degrees) => {
  const { context, page, button, canvas, moveTo, write, resize } = await open()
  const isText = name.endsWith('text')
  if (isText) await write('Happy Birthday')
  else {
    await button('Stickers').tap()
    await button('Party').tap()
    await button('Balloon').tap()
  }
  await resize(scale, degrees)
  const seen = []
  for (const [x, y] of PLACES) {
    await moveTo(x, y)
    const found = await handles(page)
    const where = `${name} at ${x}, ${y}: ${JSON.stringify(found)}`
    const names = found.map(({ name }) => name.split(' ')[0].toLowerCase())
    seen.push(names.length)
    expect(names, where).toEqual(expect.arrayContaining(['delete', 'turn']))
    // Copy is hidden first.
    if (isText && names.includes('copy')) expect(names, where).toContain('edit')
    const angle = (degrees * Math.PI) / 180
    for (const [index, a] of found.entries()) {
      for (const b of found.slice(index + 1)) {
        // The touch areas are turned like the sticker.
        const [dx, dy] = [a.x - b.x, a.y - b.y]
        const along = Math.abs(dx * Math.cos(angle) + dy * Math.sin(angle))
        const across = Math.abs(dy * Math.cos(angle) - dx * Math.sin(angle))
        expect(Math.max(along, across), where).toBeGreaterThanOrEqual(44)
      }
      const isOptional = !/Delete|turn/.test(a.name)
      if (isOptional) {
        expect(a.reachable, where).toBe(true)
        expect(a.x, where).toBeGreaterThan(canvas.x - 9)
        expect(a.x, where).toBeLessThan(canvas.x + canvas.width + 9)
      }
    }
    if (x === 0.5 && y === 0.5) expect(names.length, where).toBe(isText ? 4 : 3)
  }
  // At the left edge, in the corners and so on, some are hidden.
  expect(Math.min(...seen)).toBeLessThan(isText ? 4 : 3)
  await moveTo(0.5, 0.5)
  await button(isText ? 'Copy text' : 'Copy sticker').tap()
  expect(await page.locator('.stage .sticker').count()).toBe(2)
  expect(page.problems).toEqual([])
  await context.close()
})

test('the buttons are hidden while something moves, and Polaroids have none', async () => {
  const { context, page, cdp, button } = await open()
  await button('Stickers').tap()
  await button('Party').tap()
  await button('Balloon').tap()
  const [x, y] = await middleOf(page.locator('.stage .sticker'))
  const point = (by) => [{ id: 0, x: x + by, y }]
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(0) })
  for (const by of [5, 10, 20]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(by) })
  await expect.poll(async () => (await handles(page)).map(({ name }) => name)).toEqual(['turn'])
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(async () => (await handles(page)).length).toBe(3)

  await page.waitForTimeout(300)
  await button('Frames').tap()
  await button('1 photo, layout 2').tap()
  // Above the balloon
  await page.touchscreen.tap(195, 260)
  await page.locator('.selection').waitFor()
  expect((await handles(page)).map(({ name }) => name)).toEqual(['turn'])
  expect(page.problems).toEqual([])
  await context.close()
})
