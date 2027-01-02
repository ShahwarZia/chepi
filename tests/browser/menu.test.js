import { afterAll, beforeAll, expect, test } from 'vitest'
import { touch } from './gestures.js'
import { launch, newPhone, REAL } from './phone.js'
import { pick, samplePhotos } from './samples.js'

let browser
let photos
beforeAll(async () => {
  browser = await launch()
  photos = await samplePhotos(browser, 9, { width: 600, height: 800 })
})
afterAll(() => browser.close())

const images = (page) => page.locator('.stage image')

async function openLayout(count, layout = 'Layout 1') {
  const phone = await newPhone(browser)
  const { page } = phone
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page.goto(REAL)
  await button('Pick a layout').tap()
  await button(count === 1 ? '1 photo' : `${count} photos`).tap()
  await button(layout).tap()
  return { ...phone, button }
}

/** The photos in the places of a grid and in the strip, by their address */
const state = (page) =>
  page.evaluate(() => [
    [...document.querySelectorAll('.stage svg > *:not(:first-child)')]
      .filter((place) => place.matches('g, .empty'))
      .map((place) => place.querySelector('image')?.getAttribute('href') ?? null),
    [...document.querySelectorAll('.strip img')].map((image) => image.getAttribute('src')),
  ])

test('the sizes of the menu, and undo and redo exactly in the middle', async () => {
  const { context, page, button } = await openLayout(5)
  const box = (locator) => locator.boundingBox()
  const middle = async () => {
    const [undo, redo] = [await box(button('Undo')), await box(button('Redo'))]
    return (undo.x + redo.x + redo.width) / 2
  }
  expect(await middle()).toBe(195)
  await pick(page, button('Add a photo').first(), photos.slice(0, 5))
  await button('Share').waitFor()
  expect(await middle()).toBe(195)
  expect(await box(button('Share'))).toMatchObject({ width: 44, height: 44, x: 338 })

  expect(await box(page.locator('.modes'))).toMatchObject({ y: 610, height: 52 })
  // 148 px and the home indicator of 34 px
  expect(await box(page.locator('.panel'))).toMatchObject({ y: 662, height: 182 })
  await button('Photo 1').tap()
  const [replace, swap] = [await box(page.locator('.panel button span').nth(0)), await box(page.locator('.panel button span').nth(1))]
  expect(replace).toMatchObject({ width: 56, height: 56 })
  // As much space above the buttons as below, without the home indicator
  const choices = await box(page.locator('.choices'))
  expect(choices.y - 674).toBeCloseTo(810 - choices.y - choices.height, 0)
  await button('Swap').tap()
  await page.getByText('Tap the photo to swap with.').waitFor()
  expect((await box(page.locator('.choices'))).y).toBe(choices.y)
  await button('Swap').tap()
  expect(swap.x - replace.x).toBe(56 + 28)

  await button('Frames').tap()
  const groups = ['Layout', 'Shape', 'Borders', 'Colour', 'Pattern']
  for (const group of groups) {
    await button(group).tap()
    expect(await box(page.locator('.choices'))).toMatchObject({ x: 0, y: 674, width: 390, height: 76 })
    const row = await Promise.all(groups.map(async (name) => box(button(name))))
    for (const { y, height } of row) expect([y, height]).toEqual([766, 44])
    expect(row[1].x - row[0].x - row[0].width).toBeCloseTo(2, 3)
    expect((row[0].x + row[4].x + row[4].width) / 2).toBeCloseTo(195, 0)
    // In every group, the lines can be moved.
    expect(await page.locator('.stage .handle').count()).toBe(4)
  }
  const tiles = await page.locator('.choices button').all()
  expect(tiles).toHaveLength(10)
  for (const tile of tiles) expect(await box(tile)).toMatchObject({ y: 684, width: 56, height: 56 })
  await button('Colour').tap()
  const circles = await page.locator('.color span').all()
  expect(circles).toHaveLength(9)
  for (const circle of circles) expect(await box(circle)).toMatchObject({ width: 34, height: 34 })
  expect((await box(circles[8])).x + 34).toBeLessThanOrEqual(374)

  await button('Layout').tap()
  expect(await box(button('5 photos, layout 1'))).toMatchObject({ width: 56, height: 70 })
  await button('Stickers').tap()
  for (const group of ['Party', 'Love', 'Nature', 'Food', 'Decoration']) {
    await button(group).tap()
    expect(await button('Paste').count()).toBe(0)
    expect(await box(page.locator('.sticker').first())).toMatchObject({ x: 16 })
  }
  await button('Custom').tap()
  expect(await box(button('Paste'))).toMatchObject({ x: 16, width: 72, height: 68 })
  expect(await box(button('Photos'))).toMatchObject({ x: 96, width: 72, height: 68 })
  await page.getByText('Your own stickers appear here.').waitFor()
  expect(page.problems).toEqual([])
  await context.close()
})

test('the row of layouts opens at the current one', async () => {
  const { context, page, button } = await openLayout(3, 'Layout 10')
  await button('Frames').tap()
  const { x, width } = await button('3 photos, layout 10').boundingBox()
  expect(x).toBeGreaterThan(0)
  expect(x + width).toBeLessThanOrEqual(374)
  await button('3 photos, layout 10').tap()
  await context.close()
})

test('four photos chosen at once fill four places in one undo step', async () => {
  const { context, page, button } = await openLayout(4)
  // The tapped place gets the first photo, the others follow in reading order.
  await pick(page, button('Add a photo').nth(2), photos.slice(0, 4))
  await expect.poll(() => images(page).count()).toBe(4)
  await page.locator('.strip').waitFor({ state: 'detached' })
  const [filled] = await state(page)
  await button('Undo').tap()
  expect(await state(page)).toEqual([[null, null, null, null], []])
  expect(await button('Undo').isDisabled()).toBe(true)
  await button('Redo').tap()
  expect((await state(page))[0]).toEqual(filled)

  // Which photo is where: the names are gone, but all sample photos have another colour in the middle.
  const colors = (addresses) =>
    page.evaluate(
      (addresses) =>
        Promise.all(
          addresses.map(async (address) => {
            const bitmap = await createImageBitmap(await (await fetch(address)).blob())
            const context = new OffscreenCanvas(1, 1).getContext('2d')
            context.drawImage(bitmap, 0, 0, 1, 1)
            return [...context.getImageData(0, 0, 1, 1).data].map((value) => Math.round(value / 8)).join()
          }),
        ),
      addresses,
    )
  const originals = await colors(
    photos.slice(0, 4).map(({ buffer }) => `data:image/jpeg;base64,${buffer.toString('base64')}`),
  )
  const order = (await colors(filled)).map((color) => originals.indexOf(color))
  expect(order).toEqual([1, 2, 0, 3])
  await context.close()
})

test('photos without a place wait in the strip, which works in every mode', async () => {
  const { context, page, button } = await openLayout(2)
  await button('Stickers').tap()
  expect(await page.locator('.strip').count()).toBe(0)
  await button('Pictures').tap()
  await pick(page, button('Add a photo').first(), photos.slice(0, 4))
  await page.getByText('2 photos waiting').waitFor()
  expect(await page.locator('.strip').boundingBox()).toMatchObject({ y: 554, height: 56 })
  const [[a, b], [c, d]] = await state(page)
  for (const mode of ['Pictures', 'Frames', 'Stickers']) {
    await button(mode).tap()
    await button('Waiting photo 1').tap()
    await button('Photo 2').tap()
    expect(await state(page)).toEqual([[a, c], [b, d]])
    await button('Undo').tap()
    expect(await state(page)).toEqual([[a, b], [c, d]])
  }
  await button('Undo').tap()
  expect(await state(page)).toEqual([[null, null], []])
  expect(page.problems).toEqual([])
  await context.close()
})

test('a collage never gets more than 9 photos', async () => {
  const { context, page, button } = await openLayout(3)
  await pick(page, button('Add a photo').first(), photos.slice(0, 8))
  await page.getByText('5 photos waiting').waitFor()
  await button('Photo 1').tap()
  await button('Remove').tap()
  await pick(page, button('Add a photo'), photos.slice(0, 4))
  await page.getByText('The first 2 are used.').waitFor()
  await page.getByText('6 photos waiting').waitFor()
  expect(await images(page).count()).toBe(3)
  await context.close()
})

test('undo and a gesture while several photos are still being opened', async () => {
  const large = await samplePhotos(browser, 4, { width: 5000, height: 4000 })
  const { context, page, cdp, button } = await openLayout(4)
  await pick(page, button('Add a photo').first(), large)
  await images(page).first().waitFor({ state: 'attached' })
  expect(await images(page).count()).toBeLessThan(4)
  await button('Undo').tap()
  expect(await images(page).count()).toBe(0)
  await page.locator('.strip').waitFor({ state: 'detached' })
  // All of them belong to the step that was undone.
  expect(await images(page).count()).toBe(0)
  await button('Redo').tap()
  expect(await images(page).count()).toBe(4)
  await button('Undo').tap()

  await pick(page, button('Add a photo').first(), large)
  await images(page).first().waitFor({ state: 'attached' })
  await button('Frames').tap()
  const handle = await page.locator('.stage .handle:not(.upright)').boundingBox()
  const [x, y] = [handle.x + handle.width / 2, handle.y]
  await touch(page, cdp, [[[x, y], [x, y - 60]]], { steps: 40 })
  const first = () => page.locator('.stage svg svg').first().getAttribute('height')
  const moved = await first()
  await expect.poll(() => images(page).count(), { timeout: 10_000 }).toBe(4)
  await page.locator('.strip').waitFor({ state: 'detached' })
  expect(await first()).toBe(moved)
  // First the line, then all photos
  await button('Undo').tap()
  expect(await images(page).count()).toBe(4)
  await button('Undo').tap()
  expect(await images(page).count()).toBe(0)
  expect(page.problems).toEqual([])
  await context.close()
})
