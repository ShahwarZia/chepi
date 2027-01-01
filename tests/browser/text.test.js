import { afterAll, beforeAll, expect, test } from 'vitest'
import { named, openCollage } from './collage.js'
import { middleOf, touch } from './gestures.js'
import { launch, newPage, REAL, waitForServiceWorker } from './phone.js'
import { samplePhotos } from './samples.js'

let browser
let photos
beforeAll(async () => {
  browser = await launch()
  photos = await samplePhotos(browser, 2)
})
afterAll(() => browser.close())

async function openText() {
  const phone = await openCollage(browser, photos)
  await phone.button('Text').tap()
  return { ...phone, ...tools(phone.page) }
}

function tools(page) {
  const button = named(page)
  const texts = () =>
    page.locator('.stage g.text').evaluateAll((all) =>
      all.map((one) => {
        const { x, y, width, height } = one.getBoundingClientRect()
        return { lines: [...one.querySelectorAll('text')].map((line) => line.textContent), x, y, width, height }
      }),
    )
  const field = page.getByRole('textbox', { name: 'Your text' })
  const write = async (text) => {
    await button('Add text').tap()
    await page.locator('.bar.ready').waitFor()
    await field.fill(text)
    await button('Done').tap()
    await page.locator('.bar.ready').waitFor({ state: 'detached' })
  }
  const beside = () => page.touchscreen.tap(195, 115)
  return { texts, field, write, beside }
}

test('add, type live, edit, empty and undo a text', async () => {
  const { context, page, button, texts, field, beside } = await openText()
  const add = await button('Add text').boundingBox()
  // In the middle of the panel
  expect([add.x + add.width / 2, add.y + add.height / 2]).toEqual([195, 742])
  const stage = await page.locator('.stage').boundingBox()

  await button('Add text').tap()
  // During the same tap, because iOS opens the keyboard only then
  expect(await field.evaluate((one) => one === document.activeElement)).toBe(true)
  // The keyboard takes the lower part.
  await page.setViewportSize({ width: 390, height: 500 })
  await page.locator('.bar.ready').waitFor()
  await page.waitForTimeout(700)
  const bar = await page.locator('.bar').boundingBox()
  expect(bar.y + bar.height).toBeCloseTo(500, 0)
  await page.keyboard.type('Happy')
  expect((await texts()).map(({ lines }) => lines)).toEqual([['Happy']])
  await page.keyboard.press('Enter')
  await page.keyboard.type('Birthday!')
  const [live] = await texts()
  expect(live.lines).toEqual(['Happy', 'Birthday!'])
  expect(live.y).toBeGreaterThan(104)
  expect(live.y + live.height).toBeLessThan(bar.y)
  await button('Done').tap()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(300)
  expect(await page.locator('.stage').boundingBox()).toEqual(stage)

  // Everything that was typed is one step.
  await button('Undo').tap()
  expect(await texts()).toEqual([])
  await button('Redo').tap()
  expect((await texts()).length).toBe(1)

  // The first tap selects, the second one edits, a tap beside it deselects.
  const text = button('Happy\nBirthday!')
  await beside()
  await text.tap()
  await button('Delete text').waitFor()
  expect(await page.locator('.bar.ready').count()).toBe(0)
  await beside()
  await button('Add text').waitFor()
  await text.tap()
  await text.tap()
  await page.locator('.bar.ready').waitFor()
  expect(await field.inputValue()).toBe('Happy\nBirthday!')
  await field.fill('Hi')
  // Beside the field
  await page.touchscreen.tap(195, 300)
  await page.locator('.bar.ready').waitFor({ state: 'detached' })
  expect((await texts()).map(({ lines }) => lines)).toEqual([['Hi']])

  // An empty text is removed, and can come back with undo.
  await button('Hi').tap()
  await page.locator('.bar.ready').waitFor()
  await field.fill('  \n')
  await button('Done').tap()
  expect(await texts()).toEqual([])
  await button('Undo').tap()
  expect((await texts()).length).toBe(1)
  await button('Delete text').tap()
  expect(await texts()).toEqual([])

  // Nothing typed leaves nothing behind, not even a step.
  await button('Undo').tap()
  await beside()
  await button('Add text').tap()
  await page.locator('.bar.ready').waitFor()
  await button('Done').tap()
  expect(await button('Redo').isDisabled()).toBe(false)
  expect(page.problems).toEqual([])
  await context.close()
})

test('a long text fits, moves with the fingers, and only in its own mode', async () => {
  const { context, page, cdp, button, texts, write } = await openText()
  const canvas = await page.locator('.stage svg').first().boundingBox()
  await write('A long text that somebody writes without any line break')
  const [before] = await texts()
  expect(before.width).toBeLessThan(canvas.width * 0.91)
  await page.getByRole('button', { name: 'Undo', exact: true }).tap()
  await write('Hello')

  const [text] = await texts()
  const middle = await middleOf(page.locator('.stage g.text'))
  await touch(page, cdp, [[middle, [middle[0] + 50, middle[1] + 60]]], { steps: 30 })
  const [moved] = await texts()
  expect(Math.abs(moved.x - text.x - 50)).toBeLessThan(8)
  expect(Math.abs(moved.y - text.y - 60)).toBeLessThan(8)
  // The handle in the corner makes it larger.
  const handle = await middleOf(page.locator('.handle.turn'))
  await touch(page, cdp, [[handle, [handle[0] + 40, handle[1] + 20]]], { steps: 10 })
  expect((await texts())[0].width).toBeGreaterThan(moved.width * 1.2)

  await button('Stickers').tap()
  expect(await button('Hello').count()).toBe(0)
  await button('Party').tap()
  await button('Balloon').tap()
  const order = () =>
    page.locator('.stage .view > svg').first().evaluate((svg) => [...svg.children].slice(-2).map((one) => one.tagName))
  expect(await order()).toEqual(['g', 'image'])
  await button('Text').tap()
  expect(await button('Balloon').count()).toBe(0)
  await button('Hello').tap()
  expect(await order()).toEqual(['image', 'g'])
  expect(page.problems).toEqual([])
  await context.close()
})

test('sizes of the tiles, and font, colour and style', async () => {
  const { context, page, button, texts, write } = await openText()
  await write('Hello')
  const style = () =>
    page.locator('.stage g.text').evaluate((one) => {
      const line = one.querySelector('text')
      const label = one.querySelector('rect')?.getAttribute('fill') ?? null
      return [line.getAttribute('font-family').split(',')[0], line.getAttribute('fill'), line.getAttribute('text-anchor'), label]
    })
  expect(await style()).toEqual(["'Hanken Grotesk Variable'", '#1f1d19', 'middle', '#ffffff'])
  const pressed = (name) => button(name).getAttribute('aria-pressed')
  const tiles = await page.locator('.choices button').all()
  expect(tiles).toHaveLength(6)
  for (const tile of tiles) expect(await tile.boundingBox()).toMatchObject({ width: 72, height: 60 })
  const [{ width }] = await texts()
  await button('Rubik Mono One').tap()
  await expect.poll(style).toEqual(["'Rubik Mono One'", '#1f1d19', 'middle', '#ffffff'])
  expect((await texts())[0].width).toBeGreaterThan(width * 1.2)
  expect(await pressed('Rubik Mono One')).toBe('true')

  await button('Colour').tap()
  expect(await page.locator('.color').count()).toBe(9)
  await button('Cream').tap()
  expect((await style()).slice(1)).toEqual(['#f6efe2', 'middle', '#1f1d19'])
  await page.getByLabel('Own colour').fill('#123456')
  expect((await style())[1]).toBe('#123456')

  await button('Style').tap()
  await button('Left').tap()
  await button('Label').tap()
  expect((await style()).slice(2)).toEqual(['start', null])
  expect([await pressed('Left'), await pressed('Centre'), await pressed('Label')]).toEqual(['true', 'false', 'false'])
  for (let step = 0; step < 5; step++) await button('Undo').tap()
  expect(await style()).toEqual(["'Hanken Grotesk Variable'", '#1f1d19', 'middle', '#ffffff'])
  expect(page.problems).toEqual([])
  await context.close()
})

test('the label also fits letters from a font file that is loaded later', async () => {
  const { context, page, texts, write } = await openText()
  await write('ğğğğğğğğğğ łłłłłłłłłł')
  const [{ width }] = await texts()
  const [text, label] = await page.locator('.stage g.text').evaluate((one) =>
    ['text', 'rect'].map((name) => one.querySelector(name).getBBox().width),
  )
  // Without the space at both sides, 0.4 of the letters each
  const size = await page.locator('.stage g.text text').evaluate((one) => Number(one.getAttribute('font-size')))
  expect(label - 0.8 * size).toBeCloseTo(text, -1)
  expect(width).toBeGreaterThan(0)
  await context.close()
})

test('texts are still there after closing the app, also offline', async () => {
  const { context, page, button, write } = await openText()
  await waitForServiceWorker(page)
  await write('Grüße\nسالگرہ')
  await button('Lobster').tap()
  await page.waitForTimeout(800)
  const before = await page.locator('.stage g.text').innerHTML()
  await page.close()
  await context.setOffline(true)
  const { page: again } = await newPage(context)
  await again.goto(REAL)
  // Also on the start screen
  await again.locator('.large g.text').waitFor()
  await again.locator('.open').first().tap()
  const plain = (html) => html.replace(/ data-v-\w+=""/g, '')
  expect(plain(await again.locator('.stage g.text').innerHTML())).toBe(plain(before))
  await expect.poll(() => again.evaluate(() => document.fonts.check("400 20px 'Lobster'"))).toBe(true)
  expect(again.problems).toEqual([])
  await context.close()
})

test('a text that is being typed is kept if the phone closes the app', async () => {
  const { context, page, button, field, texts } = await openText()
  await button('Add text').tap()
  await page.locator('.bar.ready').waitFor()
  await field.fill('Almost lost')
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.waitForTimeout(400)
  await page.reload()
  await page.locator('.open').first().tap()
  await expect.poll(async () => (await texts()).map(({ lines }) => lines)).toEqual([['Almost lost']])
  await context.close()
})
