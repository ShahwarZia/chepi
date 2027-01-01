import { afterAll, beforeAll, expect, test } from 'vitest'
import { openCollage } from './collage.js'
import { middleOf, touch } from './gestures.js'
import { launch } from './phone.js'
import { pick, samplePhotos } from './samples.js'

let browser
let photos
beforeAll(async () => {
  browser = await launch()
  photos = await samplePhotos(browser, 1)
})
afterAll(() => browser.close())

/** Keys of both lists, and the number of stored pictures. */
const stored = (page) =>
  page.evaluate(async () => {
    const done = (request) => new Promise((resolve) => (request.onsuccess = () => resolve(request.result)))
    const database = await done(indexedDB.open('chepi:/chepi/'))
    const transaction = database.transaction(['imported', 'recent', 'pictures'])
    const [imported, recent, pictures] = await Promise.all([
      done(transaction.objectStore('imported').count()),
      done(transaction.objectStore('recent').count()),
      done(transaction.objectStore('pictures').count()),
    ])
    database.close()
    return { imported, recent, pictures: pictures / 3 }
  })

async function cutOut(page, color) {
  const base64 = await page.evaluate(async (color) => {
    const canvas = new OffscreenCanvas(300, 300)
    const context = canvas.getContext('2d')
    context.fillStyle = color
    context.fillRect(60, 60, 180, 180)
    return new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer()).toBase64()
  }, color)
  return { name: `${color}.png`, mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') }
}

async function openWithCutOuts() {
  const phone = await openCollage(browser, photos)
  const { page, button } = phone
  const tiles = page.locator('.choices .sticker')
  const crosses = page.locator('.choices .delete')
  const inCollage = () => page.locator('.stage .view > svg > image').count()
  await button('Stickers').tap()
  await button('Custom').tap()
  for (const [index, color] of ['red', 'green', 'blue'].entries()) {
    await pick(page, button('Photos'), [await cutOut(page, color)])
    await expect.poll(() => tiles.count()).toBe(index + 1)
  }
  const hold = async (tile) => {
    const middle = await middleOf(tile)
    await touch(page, phone.cdp, [[middle, middle]], { steps: 1, hold: 700 })
  }
  const sources = () => tiles.locator('img').evaluateAll((all) => all.map((one) => one.src))
  return { ...phone, tiles, crosses, hold, sources, inCollage }
}

test('hold to delete: in Custom and Recent separately, and collages keep their stickers', async () => {
  const { context, page, button, tiles, crosses, hold, sources, inCollage } = await openWithCutOuts()
  const before = await sources()
  const wobbling = () =>
    page.locator('.choices').evaluate((row) =>
      row.getAnimations({ subtree: true }).map(({ effect }) => effect.target.tagName),
    )
  expect(await wobbling()).toEqual([])
  await page.evaluate(() => {
    window.vibrations = 0
    navigator.vibrate = () => ++window.vibrations > 0
  })
  await hold(tiles.nth(1))
  await expect.poll(() => crosses.count()).toBe(3)
  expect(await page.evaluate(() => window.vibrations)).toBe(1)
  // Only the pictures, not the buttons to delete them
  expect(await wobbling()).toEqual(['IMG', 'IMG', 'IMG'])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await wobbling()).toEqual([])
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  // Holding adds nothing, and lifting the finger does not end it.
  expect(await inCollage()).toBe(3)
  await crosses.nth(1).tap()
  await expect.poll(sources).toEqual([before[0], before[2]])
  expect(await crosses.count()).toBe(2)

  // A tap on a sticker only ends it.
  await tiles.first().tap()
  expect(await crosses.count()).toBe(0)
  expect(await wobbling()).toEqual([])
  expect(await inCollage()).toBe(3)
  await tiles.first().tap()
  await expect.poll(inCollage).toBe(4)

  // Recent still has all three.
  await button('Recent').tap()
  await expect.poll(() => tiles.count()).toBe(3)
  const recent = await sources()
  await hold(tiles.first())
  await crosses.first().tap()
  await expect.poll(sources).toEqual(recent.slice(1))
  // Another group ends it.
  await button('Party').tap()
  await button('Custom').tap()
  expect(await crosses.count()).toBe(0)
  expect(await tiles.count()).toBe(2)
  expect(await inCollage()).toBe(4)
  expect(await stored(page)).toEqual({ imported: 2, recent: 2, pictures: 4 })

  // Still gone after closing the app
  await page.reload()
  await page.locator('.open').first().tap()
  await button('Stickers').tap()
  await expect.poll(() => tiles.count()).toBe(2)
  await expect.poll(inCollage).toBe(4)
  await button('Custom').tap()
  expect(await tiles.count()).toBe(2)
  expect(page.problems).toEqual([])
  await context.close()
})

test('the last one ends it, library stickers leave Recent too, and unused pictures are deleted', async () => {
  const { context, page, button, tiles, crosses, hold } = await openWithCutOuts()
  await button('Party').tap()
  await button('Balloon').tap()
  for (const [group, count, empty] of [
    ['Custom', 3, 'Your own stickers appear here.'],
    ['Recent', 4, 'Stickers you use appear here.'],
  ]) {
    await button(group).tap()
    await expect.poll(() => tiles.count()).toBe(count)
    await hold(tiles.first())
    for (let left = count - 1; left >= 0; left--) {
      await crosses.first().tap()
      await expect.poll(() => tiles.count()).toBe(left)
    }
    await page.getByText(empty).waitFor()
  }
  // The collage still uses the pictures.
  await button('Back to my collages').tap()
  await page.waitForTimeout(400)
  expect(await stored(page)).toEqual({ imported: 0, recent: 0, pictures: 4 })
  await button('Menu for Today').tap()
  await button('Delete').tap()
  await page.getByText('Delete this collage?').waitFor()
  await button('Delete').tap()
  await expect.poll(() => stored(page)).toEqual({ imported: 0, recent: 0, pictures: 0 })
  expect(page.problems).toEqual([])
  await context.close()
})

test('swiping the row does not delete anything, and a deleted cut-out can be imported again', async () => {
  const { context, page, cdp, button, tiles, crosses, hold } = await openWithCutOuts()
  const [x, y] = await middleOf(tiles.nth(2))
  await touch(page, cdp, [[[x, y], [x - 60, y]]], { steps: 6, hold: 700 })
  expect(await crosses.count()).toBe(0)
  await hold(tiles.first())
  await crosses.first().tap()
  await expect.poll(() => tiles.count()).toBe(2)
  // The collage above ends it too.
  await page.touchscreen.tap(195, 115)
  expect(await crosses.count()).toBe(0)
  await pick(page, button('Photos'), [await cutOut(page, 'blue')])
  await expect.poll(() => tiles.count()).toBe(3)
  // It was still stored for Recent, so there is no second copy.
  expect(await stored(page)).toEqual({ imported: 3, recent: 3, pictures: 4 })
  // The button appears under a finger that holds the corner. Lifting that finger must not delete.
  const box = await tiles.first().boundingBox()
  const corner = [box.x + box.width - 12, box.y + 12]
  await touch(page, cdp, [[corner, corner]], { steps: 1, hold: 700 })
  await expect.poll(() => crosses.count()).toBe(3)
  await page.waitForTimeout(400)
  expect(await tiles.count()).toBe(3)
  expect(page.problems).toEqual([])
  await context.close()
})
