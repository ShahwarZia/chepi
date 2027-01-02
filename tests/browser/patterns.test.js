import { afterAll, beforeAll, expect, test } from 'vitest'
import { difference, named, onScreen, openCollage } from './collage.js'
import { middleOf, touch } from './gestures.js'
import { launch, newPage, REAL } from './phone.js'
import { pick, samplePhotos } from './samples.js'

let browser
let photos
beforeAll(async () => {
  browser = await launch()
  photos = await samplePhotos(browser, 5)
})
afterAll(() => browser.close())

/** Polaroids show the most of what lies behind them. */
async function openPatterns() {
  const phone = await openCollage(browser, photos.slice(0, 4), { layout: 'Layout 6' })
  await phone.button('Frames').tap()
  return phone
}

/** What the database has: the style of the collage and the number of pictures. */
const stored = (page) =>
  page.evaluate(async () => {
    const done = (request) => new Promise((resolve) => (request.onsuccess = () => resolve(request.result)))
    const database = await done(indexedDB.open('chepi:/chepi/'))
    const [collage] = await done(database.transaction('collages').objectStore('collages').getAll())
    const pictures = await done(database.transaction('pictures').objectStore('pictures').count())
    database.close()
    return { style: collage?.collage.style, pictures: pictures / 3 }
  })

test('colour, pattern and photo replace each other, and are still there later', async () => {
  const { context, page, button } = await openPatterns()
  const pressed = (name) => button(name).getAttribute('aria-pressed')
  const pattern = page.locator('.stage .background path')
  await button('Pattern').tap()
  expect(await pressed('None')).toBe('true')
  await button('Dots').tap()
  expect(await pressed('Dots')).toBe('true')
  expect(await pattern.getAttribute('fill')).toBe('#c7c4bc')
  await button('Colour').tap()
  await button('Kite red').tap()
  expect(await pattern.getAttribute('fill')).toBe('#f2cfd0')

  await button('Pattern').tap()
  await pick(page, button('Own photo'), [photos[4]])
  await page.locator('.stage .background image').waitFor({ state: 'attached' })
  expect([await pressed('Own photo'), await pressed('Dots'), await pressed('None')]).toEqual(['true', 'false', 'false'])
  expect(await pattern.count()).toBe(0)
  await expect.poll(async () => (await stored(page)).pictures).toBe(5)
  const before = await onScreen(page)

  // The same colour as before the photo also replaces it.
  await button('Colour').tap()
  expect(await pressed('Kite red')).toBe('false')
  await button('Kite red').tap()
  expect(await page.locator('.stage .background').count()).toBe(0)
  await button('Undo').tap()
  await page.locator('.stage .background image').waitFor({ state: 'attached' })
  await button('Pattern').tap()
  await page.waitForTimeout(700)
  await page.close()

  const { page: again } = await newPage(context)
  const buttonAgain = named(again)
  await again.goto(REAL)
  await again.locator('.open').first().tap()
  await again.locator('.stage .background image').waitFor({ state: 'attached' })
  await buttonAgain('Frames').tap()
  await again.waitForTimeout(500)
  expect(await difference(again, before, await onScreen(again))).toBeLessThan(1)
  await buttonAgain('Pattern').tap()
  await buttonAgain('None').tap()
  expect(await again.locator('.stage .background').count()).toBe(0)
  await expect.poll(async () => (await stored(again)).style.photo).toBe(null)

  // Undo can still bring the photo back, so it stays stored.
  await buttonAgain('Back to my collages').tap()
  await buttonAgain('Pick photos').waitFor()
  await again.waitForTimeout(500)
  expect((await stored(again)).pictures).toBe(5)
  await again.locator('.open').first().tap()
  await buttonAgain('Undo').tap()
  await again.locator('.stage .background image').waitFor({ state: 'attached' })

  // A new change before the photo was chosen takes it out of the steps. Then the start screen deletes it.
  await buttonAgain('Undo').tap()
  await buttonAgain('Frames').tap()
  await buttonAgain('Colour').tap()
  await buttonAgain('Sage').tap()
  await buttonAgain('Back to my collages').tap()
  await expect.poll(async () => (await stored(again)).pictures).toBe(4)
  expect(again.problems).toEqual([])
  await context.close()
})

test('9 photos and a background photo are possible', async () => {
  const phone = await openCollage(browser, [...photos, ...photos.slice(0, 4)])
  const { context, page, button } = phone
  await button('Frames').tap()
  await button('Pattern').tap()
  await pick(page, button('Own photo'), [photos[0]])
  await page.locator('.stage .background image').waitFor({ state: 'attached' })
  expect(await page.locator('.strip').count()).toBe(0)
  await expect.poll(async () => (await stored(page)).pictures).toBe(10)
  expect(page.problems).toEqual([])
  await context.close()
})

test('a pattern is not made again while a finger moves something', async () => {
  const { context, page, cdp, button } = await openPatterns()
  await button('Pattern').tap()
  await button('Confetti').tap()
  await page.evaluate(() => {
    window.changes = 0
    const observer = new MutationObserver((changes) => (window.changes += changes.length))
    observer.observe(document.querySelector('.stage .background'), { subtree: true, childList: true, attributes: true })
  })
  const [x, y] = await middleOf(page.locator('.stage g[transform]').last())
  const before = await page.locator('.stage g[transform]').last().getAttribute('transform')
  await touch(page, cdp, [[[x, y], [x + 40, y + 40]]])
  expect(await page.locator('.stage g[transform]').last().getAttribute('transform')).not.toBe(before)
  expect(await page.evaluate(() => window.changes)).toBe(0)
  await context.close()
})
