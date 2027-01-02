import { afterAll, beforeAll, expect, test } from 'vitest'
import { difference, named, onScreen } from './collage.js'
import { launch, newPhone, REAL } from './phone.js'
import { pick, samplePhotos } from './samples.js'

let browser
beforeAll(async () => {
  browser = await launch()
})
afterAll(() => browser.close())

test.each([1, 5, 9])('the previews with %i photos match the collage that opens', async (count) => {
  // Wide photos in tall places show whether the crop is the same.
  const photos = await samplePhotos(browser, count, { width: 1200, height: 800 })
  let layouts = 1
  let compared = 0
  for (let index = 0; index < layouts; index++) {
    const { context, page } = await newPhone(browser, { scale: 2 })
    const button = named(page)
    await page.goto(REAL)
    await pick(page, button('Pick photos'), photos)
    const previews = page.getByRole('button', { name: /^Layout/ })
    layouts = await previews.count()
    await expect.poll(() => page.locator('.layouts image').count()).toBe(layouts * count)
    await page.locator('.progress').waitFor({ state: 'detached' })
    const preview = previews.nth(index)
    await preview.scrollIntoViewIfNeeded()
    await page.waitForTimeout(300)
    const { x, y, width, height } = await preview.locator('svg').first().boundingBox()
    const small = { base64: (await page.screenshot()).toString('base64'), box: [x, y, width, height].map((side) => side * 2) }
    const ids = (place) => page.locator(`${place} svg svg`).evaluateAll((all) => all.map((one) => one.getAttribute('viewBox')))
    const crops = (await ids('.layouts')).slice(index * count, (index + 1) * count)
    await preview.tap()
    await expect.poll(() => page.locator('.stage image').count()).toBe(count)
    await page.waitForTimeout(300)
    expect(await ids('.stage')).toEqual(crops)
    // In the preview every line is blurred a little more, but another photo would give at least 20.
    expect(await difference(page, await onScreen(page), small), `layout ${index + 1}`).toBeLessThan(5)
    compared++
    expect(page.problems).toEqual([])
    await context.close()
  }
  expect(compared).toBe({ 1: 2, 5: 9, 9: 7 }[count])
})

test('places stay grey until their photo is ready, and layouts can be tapped at any time', async () => {
  const photos = await samplePhotos(browser, 9, { width: 4000, height: 3000 })
  const { context, page } = await newPhone(browser)
  const button = named(page)
  await page.goto(REAL)
  await pick(page, button('Pick photos'), photos)
  await page.locator('.layouts image').first().waitFor({ state: 'attached' })
  const counts = await page.evaluate(() =>
    ['image', '.empty'].map((kind) => document.querySelector('.layouts button').querySelectorAll(kind).length),
  )
  expect(counts[0]).toBeGreaterThan(0)
  expect(counts[1]).toBeGreaterThan(0)
  expect(counts[0] + counts[1]).toBe(9)
  await button('Layout 2').tap()
  await expect.poll(() => page.locator('.stage image').count(), { timeout: 20_000 }).toBe(9)

  // The layouts in Frames and those without photos stay grey.
  await button('Frames').tap()
  expect(await page.locator('.choices image').count()).toBe(0)
  await button('Back to my collages').tap()
  await button('Pick a layout').tap()
  await button('9 photos').tap()
  expect(await page.getByRole('button', { name: /^Layout/ }).count()).toBe(7)
  expect(await page.locator('.layouts image').count()).toBe(0)
  expect(page.problems).toEqual([])
  await context.close()
})
