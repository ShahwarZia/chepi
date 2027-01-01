import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { launch, newPhone, REAL } from './phone.js'
import { pick, samplePhotos } from './samples.js'

let browser
beforeAll(async () => {
  browser = await launch()
})
afterAll(() => browser.close())

const photosOnStage = (page) => page.locator('.stage image')

test('9 photos with 24 megapixels appear one after another and the app stays smooth', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'chepi-'))
  const photos = await samplePhotos(browser, 9, { width: 6000, height: 4000 })
  const files = photos.map(({ name, buffer }) => {
    writeFileSync(join(folder, name), buffer)
    return join(folder, name)
  })
  const { context, page } = await newPhone(browser)
  await page.goto(REAL)
  await page.evaluate(() => {
    window.longest = 0
    window.seen = []
    let last = performance.now()
    const frame = (now) => {
      window.longest = Math.max(window.longest, now - last)
      last = now
      const count = document.querySelectorAll('.stage image').length
      if (count > 0 && window.seen.at(-1) !== count) window.seen.push(count)
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
  await pick(page, page.getByRole('button', { name: 'Pick photos' }), files)
  const layouts = page.getByRole('button', { name: /^Layout/ })
  expect(await layouts.count()).toBe(2)
  await page.evaluate(() => (window.longest = 0))
  await layouts.first().tap()

  // The app can be used while photos are still being opened.
  await page.getByRole('button', { name: 'Frames' }).tap()
  await page.getByRole('button', { name: 'Shape' }).tap()
  await page.getByRole('button', { name: '1:1' }).tap()
  expect(await photosOnStage(page).count()).toBeLessThan(9)
  await page.getByRole('button', { name: 'Done' }).tap()

  await expect.poll(() => photosOnStage(page).count(), { timeout: 60_000 }).toBe(9)
  const { longest, seen } = await page.evaluate(() => ({ longest: window.longest, seen: window.seen }))
  console.log(`longest pause ${Math.round(longest)} ms, photos seen: ${seen}`)
  expect(seen.length).toBeGreaterThanOrEqual(5)
  expect(longest).toBeLessThan(250)
  expect(page.problems).toEqual([])
  await context.close()
  rmSync(folder, { recursive: true })
})

test('a file that is no photo gives a message, the others continue', async () => {
  const { context, page } = await newPhone(browser)
  await page.goto(REAL)
  const photos = await samplePhotos(browser, 2)
  const broken = { name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('no photo') }
  await pick(page, page.getByRole('button', { name: 'Pick photos' }), [photos[0], broken, photos[1]])
  await page.getByRole('button', { name: /^Layout/ }).first().tap()
  await page.getByText('1 photo could not be opened').waitFor()
  expect(await photosOnStage(page).count()).toBe(2)

  await page.getByRole('button', { name: 'OK' }).tap()
  await pick(page, page.getByRole('button', { name: 'Add a photo' }), photos.slice(0, 1))
  await expect.poll(() => photosOnStage(page).count()).toBe(3)
  await context.close()
})

test('the first 9 of more photos are used', async () => {
  const { context, page } = await newPhone(browser)
  await page.goto(REAL)
  const photos = await samplePhotos(browser, 11, { width: 300, height: 200 })
  await pick(page, page.getByRole('button', { name: 'Pick photos' }), photos)
  await page.getByText('up to 9 photos').waitFor()
  await page.getByRole('button', { name: 'OK' }).tap()
  await page.getByRole('button', { name: /^Layout/ }).first().tap()
  await expect.poll(() => photosOnStage(page).count()).toBe(9)
  await context.close()
})

test('a photo is turned the way the camera was held', async () => {
  const { context, page } = await newPhone(browser)
  await page.goto(REAL)
  const [photo] = await samplePhotos(browser, 1, { width: 1600, height: 1200 })
  // An EXIF block that says: turn by 90 degrees
  const exif = Buffer.from('ffe1002245786966000049492a00080000000100120103000100000006000000000000 00'.replace(' ', ''), 'hex')
  const buffer = Buffer.concat([photo.buffer.subarray(0, 2), exif, photo.buffer.subarray(2)])
  await pick(page, page.getByRole('button', { name: 'Pick photos' }), [{ ...photo, buffer }])
  await page.getByRole('button', { name: /^Layout/ }).first().tap()
  const image = photosOnStage(page)
  await image.waitFor({ state: 'attached' })
  expect([await image.getAttribute('width'), await image.getAttribute('height')]).toEqual(['1200', '1600'])
  await context.close()
})

test('a waiting photo swaps with a photo or fills an empty slot, in one undo step', async () => {
  const { context, page } = await newPhone(browser)
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page.goto(REAL)
  await pick(page, button('Pick photos'), await samplePhotos(browser, 4))
  await button('Layout 1').tap()
  await button('Save').waitFor()
  await button('Frames').tap()
  await button('Layout').tap()
  await button('2 photos').tap()
  await button('Layout 1').tap()
  await button('Done').tap()
  const state = () =>
    page.evaluate(() => [
      [...document.querySelectorAll('.stage svg > *:not(:first-child)')]
        .filter((place) => place.matches('svg, .empty'))
        .map((place) => place.querySelector('image')?.getAttribute('href') ?? null),
      [...document.querySelectorAll('.tray img')].map((image) => image.src),
    ])
  const [[a, b], [c, d]] = await state()
  expect(new Set([a, b, c, d]).size).toBe(4)

  // Tapping it again cancels: the collage does not react to taps any more.
  await button('Waiting photo 1').tap()
  expect(await button('Waiting photo 1').getAttribute('aria-pressed')).toBe('true')
  await button('Waiting photo 1').tap()
  expect(await button('Waiting photo 1').getAttribute('aria-pressed')).toBe('false')
  expect(await button('Photo 2').count()).toBe(0)

  await button('Waiting photo 1').tap()
  await button('Photo 2').tap()
  expect(await state()).toEqual([[a, c], [b, d]])
  await button('Undo').tap()
  expect(await state()).toEqual([[a, b], [c, d]])
  await button('Redo').tap()
  expect(await state()).toEqual([[a, c], [b, d]])

  await button('Pictures').tap()
  await button('Photo 1').tap()
  await button('Remove').tap()
  await button('Frames').tap()
  await button('Waiting photo 2').tap()
  await button('Add a photo').tap()
  expect(await state()).toEqual([[d, c], [b]])
  await button('Undo').tap()
  expect(await state()).toEqual([[null, c], [b, d]])
  expect(page.problems).toEqual([])
  await context.close()
})

test('start with a layout, change layout and shape, extra photos wait in the tray', async () => {
  const { context, page } = await newPhone(browser)
  await page.goto(REAL)
  const photos = await samplePhotos(browser, 3)
  await page.getByRole('button', { name: 'Pick a layout' }).tap()
  await page.getByRole('button', { name: '3 photos' }).tap()
  expect(await page.getByRole('button', { name: /^Layout/ }).count()).toBe(4)
  await page.getByRole('button', { name: 'Layout 2' }).tap()
  for (const photo of photos) {
    await pick(page, page.getByRole('button', { name: 'Add a photo' }).first(), [photo])
    await expect.poll(() => photosOnStage(page).count()).toBe(photos.indexOf(photo) + 1)
  }

  await page.getByRole('button', { name: 'Frames' }).tap()
  await page.getByRole('button', { name: 'Layout', exact: true }).tap()
  await page.getByRole('button', { name: '1 photo', exact: true }).tap()
  await page.getByRole('button', { name: 'Layout 1' }).tap()
  await page.getByText('2 photos waiting').waitFor()
  expect(await photosOnStage(page).count()).toBe(1)
  await page.getByRole('button', { name: '4 photos' }).tap()
  await page.getByRole('button', { name: 'Layout 1' }).tap()
  expect(await photosOnStage(page).count()).toBe(3)
  expect(await page.getByText('photos waiting').count()).toBe(0)
  expect(page.problems).toEqual([])
  await context.close()
})
