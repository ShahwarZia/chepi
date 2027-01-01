import { afterAll, beforeAll, expect, test } from 'vitest'
import { difference, named, onScreen, openCollage as openTestCollage, openPhotos, savedPicture } from './collage.js'
import { middleOf, touch } from './gestures.js'
import { launch, newPage, newPhoneWithProfile, ORIGIN, PREVIEW, REAL } from './phone.js'
import { pick, samplePhotos } from './samples.js'

let browser
let photos
beforeAll(async () => {
  browser = await launch()
  photos = await samplePhotos(browser, 9)
})
afterAll(() => browser.close())

const openCollage = (count, options) => openTestCollage(browser, photos.slice(0, count), options)

test.each([
  [1, 'Layout 1', '1:1', [3000, 3000]],
  [3, 'Layout 1', '4:5', [2400, 3000]],
  [4, 'Layout 3', '9:16', [1688, 3000]],
  [6, 'Layout 3', '2:3', [2000, 3000]],
  [9, 'Layout 2', '3:2', [3000, 2000]],
])('the saved picture matches the screen: %s photos, %s, %s', async (count, layout, shape, size) => {
  const { context, page, cdp, button } = await openCollage(count, { scale: 2, layout })
  if (shape !== '4:5') {
    await button('Frames').tap()
    await button('Shape').tap()
    await button(shape).tap()
    await button('Pictures').tap()
  }
  const untouched = await onScreen(page)
  const [x, y] = await middleOf(button('Photo 1'))
  await touch(page, cdp, [[[x - 12, y], [x - 30, y - 20]], [[x + 12, y], [x + 30, y - 20]]])
  await page.mouse.click(195, 108)
  const screen = await onScreen(page)

  await button('Share').tap()
  const saved = await savedPicture(page)
  expect(saved.type).toBe('image/jpeg')
  expect([saved.width, saved.height]).toEqual(size)
  const same = await difference(page, screen, saved)
  const other = await difference(page, untouched, saved)
  console.log(`${count} photos, ${shape}: ${same.toFixed(2)}, before the last move: ${other.toFixed(2)}`)
  expect(same).toBeLessThan(2)
  // Shows that the comparison would notice one photo in the wrong place.
  expect(other).toBeGreaterThan(same * 2)
  expect(page.problems).toEqual([])
  await context.close()
})

test.each([
  ['wide lines, round corners', { Between: 60, Outside: 40, Corners: 100 }],
  ['no lines at all', { Between: 0, Outside: 0, Corners: 0 }],
])('borders have the same proportions in the saved picture: %s', async (name, values) => {
  const { context, page, button } = await openCollage(5, { scale: 2 })
  await button('Frames').tap()
  await button('Colour').tap()
  await button('Kite red').tap()
  await button('Borders').tap()
  for (const [part, value] of Object.entries(values)) {
    await page.getByRole('slider', { name: part }).fill(String(value))
  }
  // Without the handles on the lines
  await button('Pictures').tap()
  const screen = await onScreen(page)
  await button('Share').tap()
  const same = await difference(page, screen, await savedPicture(page))
  console.log(`${name}: ${same.toFixed(2)}`)
  expect(same).toBeLessThan(2)
  expect(page.problems).toEqual([])
  await context.close()
})

test.each([
  [5, 'Layout 4', '4:5'],
  [9, 'Layout 3', '3:2'],
])('the saved picture matches the screen: %s Polaroids, %s, %s', async (count, layout, shape) => {
  const { context, page, cdp, button } = await openCollage(count, { scale: 2, layout })
  await button('Frames').tap()
  if (shape !== '4:5') {
    await button('Shape').tap()
    await button(shape).tap()
  }
  await button('Colour').tap()
  await button('Sage').tap()
  const untouched = await onScreen(page)
  // Over the edge, larger and turned
  const [x, y] = await middleOf(button('Photo 1'))
  await touch(page, cdp, [[[x - 15, y], [x - 50, y - 50]], [[x + 15, y], [x - 10, y - 10]]])
  await button('Pictures').tap()
  const screen = await onScreen(page)
  await button('Share').tap()
  const saved = await savedPicture(page)
  const same = await difference(page, screen, saved)
  const other = await difference(page, untouched, saved)
  console.log(`${count} Polaroids, ${shape}: ${same.toFixed(2)}, before the last move: ${other.toFixed(2)}`)
  expect(same).toBeLessThan(2)
  expect(other).toBeGreaterThan(same * 2)
  expect(page.problems).toEqual([])
  await context.close()
})

test('the saved picture matches the screen: stickers of every group', async () => {
  const { context, page, cdp, button } = await openCollage(4, { scale: 2 })
  const empty = await onScreen(page)
  await button('Stickers').tap()
  const [x, y, width, height] = empty.box.map((side) => side / 2)
  const corners = [[0.2, 0.2], [0.8, 0.25], [0.2, 0.8], [0.9, 0.95]]
  const names = [['Party', 'Crown'], ['Love', 'Red heart'], ['Nature', 'Butterfly'], ['Food', 'Cupcake']]
  for (const [index, [group, name]] of names.entries()) {
    await button(group).tap()
    await button(name).tap()
    const from = [x + width / 2, y + height / 2]
    const to = [x + width * corners[index][0], y + height * corners[index][1]]
    await touch(page, cdp, [[from, to]], { hold: 200 })
  }
  await button('Decoration').tap()
  await button('Ribbon').tap()
  const [cx, cy] = [x + width / 2, y + height / 2]
  await touch(page, cdp, [[[cx - 20, cy], [cx - 50, cy - 30]], [[cx + 20, cy], [cx + 50, cy + 30]]], { hold: 200 })
  await button('Pictures').tap()
  const screen = await onScreen(page)
  await button('Share').tap()
  const saved = await savedPicture(page)
  const same = await difference(page, screen, saved)
  const without = await difference(page, empty, saved)
  console.log(`Stickers: ${same.toFixed(2)}, without them: ${without.toFixed(2)}`)
  expect(same).toBeLessThan(2)
  expect(without).toBeGreaterThan(same * 2)
  expect(page.problems).toEqual([])
  await context.close()
})

test('a collage is complete after closing and opening the app', async () => {
  const { context, page, cdp, button } = await openCollage(5)
  await button('Frames').tap()
  await button('4 photos, layout 2').tap()
  await button('Pictures').tap()
  const [x, y] = await middleOf(button('Photo 1'))
  await touch(page, cdp, [[[x - 20, y], [x - 60, y + 20]], [[x + 20, y], [x + 60, y + 20]]])
  await page.mouse.click(195, 108)
  const before = await onScreen(page)
  // Closed directly after the change, without going back first
  await page.close()

  const { page: again } = await newPage(context)
  await again.goto(REAL)
  await named(again)('Today, 4 photos').tap()
  await expect.poll(() => openPhotos(again).count()).toBe(4)
  await again.waitForTimeout(300)
  const after = await onScreen(again)
  expect(await difference(again, before, after)).toBeLessThan(0.5)
  await again.getByText('1 photo waiting').waitFor()
  await named(again)('Share').tap()
  expect((await savedPicture(again)).width).toBe(2400)
  await context.close()
})

test('a collage from the version before the Polaroids opens as it was', async () => {
  const { context, page, button } = await openCollage(3)
  const before = await onScreen(page)
  await button('Back to my collages').tap()
  await page.evaluate(async () => {
    const done = (request) => new Promise((resolve) => (request.onsuccess = () => resolve(request.result)))
    const database = await done(indexedDB.open('chepi:/chepi/'))
    const store = database.transaction('collages', 'readwrite').objectStore('collages')
    const [stored] = await done(store.getAll())
    // Until phase 5, every collage had a "grid" here.
    const { arrangement: grid, ...rest } = stored.collage
    await done(store.put({ ...stored, collage: { ...rest, grid } }))
    database.close()
  })
  await page.reload()
  await button('Today, 3 photos').tap()
  await expect.poll(() => openPhotos(page).count()).toBe(3)
  await page.waitForTimeout(300)
  expect(await difference(page, before, await onScreen(page))).toBeLessThan(0.5)
  expect(page.problems).toEqual([])
  await context.close()
})

test('a picture that is missing on the phone gives a message and can be replaced', async () => {
  const { context, page, button } = await openCollage(2)
  await button('Back to my collages').tap()
  await page.evaluate(async () => {
    const done = (request) => new Promise((resolve) => (request.onsuccess = () => resolve(request.result)))
    const database = await done(indexedDB.open('chepi:/chepi/'))
    const store = database.transaction('pictures', 'readwrite').objectStore('pictures')
    const [[lost]] = await done(store.getAllKeys())
    for (const size of ['full', 'screen', 'small']) await done(store.delete([lost, size]))
    database.close()
  })
  await page.reload()
  await button('Today, 2 photos').tap()
  await page.getByText('A picture of this collage is missing').waitFor()
  await button('OK').tap()
  await expect.poll(() => openPhotos(page).count()).toBe(1)
  for (const name of ['Photo 1', 'Photo 2']) {
    await button(name).tap()
    await pick(page, button('Replace'), [photos[2]])
    await button('Undo').waitFor()
    await expect.poll(() => button('Share').isVisible()).toBe(true)
  }
  await expect.poll(() => openPhotos(page).count()).toBe(2)
  await button('Share').tap()
  expect((await savedPicture(page)).width).toBe(2400)
  await context.close()
})

async function newFullPhone() {
  const phone = await newPhoneWithProfile()
  await phone.page.goto(REAL)
  await phone.page.getByText('No collages yet').waitFor()
  await phone.cdp.send('Storage.overrideQuotaForOrigin', { origin: ORIGIN, quotaSize: 1000 })
  // Chrome remembers the free space for a while. A reload makes it look again.
  await phone.page.reload()
  return { ...phone, button: named(phone.page) }
}

test('a full storage gives a message and the collage stays open', async () => {
  const { context, page, cdp, button } = await newFullPhone()
  await pick(page, button('Pick photos'), photos.slice(0, 1))
  await button('Layout 1').tap()
  await page.getByText('Your phone has no space left').waitFor()
  await button('OK').tap()
  expect(await openPhotos(page).count()).toBe(1)

  await button('Back to my collages').tap()
  await page.getByText('This collage is not saved. Leave anyway?').waitFor()
  await button('Stay').tap()
  await button('Share').tap()
  expect((await savedPicture(page)).width).toBe(2400)
  await button('Back to editing').tap()

  // With space again, the next try saves everything.
  await cdp.send('Storage.overrideQuotaForOrigin', { origin: ORIGIN })
  await button('OK').tap()
  await button('Back to my collages').tap()
  await button('Today, 1 photo').tap()
  await expect.poll(() => openPhotos(page).count()).toBe(1)
  await context.close()
})

test('copy and delete, and photos without a collage are deleted too', async () => {
  const { context, page, button } = await openCollage(2)
  const stored = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          const request = indexedDB.open('chepi:/chepi/')
          request.onsuccess = () => {
            const transaction = request.result.transaction(['collages', 'pictures'])
            const counts = ['collages', 'pictures'].map((name) => transaction.objectStore(name).count())
            transaction.oncomplete = () => {
              request.result.close()
              resolve(counts.map(({ result }) => result))
            }
          }
        }),
    )
  await button('Back to my collages').tap()
  const collages = page.getByRole('button', { name: 'Today, 2 photos' })
  await collages.waitFor()
  expect(await stored()).toEqual([1, 6])

  await button('Menu for Today').tap()
  await button('Copy').tap()
  await expect.poll(() => collages.count()).toBe(2)
  expect(await stored()).toEqual([2, 6])

  const deleteFirst = async () => {
    await button('Menu for Today').first().tap()
    await button('Delete').tap()
    await page.getByText('Delete this collage?').waitFor()
  }
  await deleteFirst()
  await button('Keep').tap()
  expect(await collages.count()).toBe(2)
  await deleteFirst()
  await button('Delete').tap()
  await expect.poll(() => collages.count()).toBe(1)
  expect(await stored()).toEqual([1, 6])
  await deleteFirst()
  await button('Delete').tap()
  await page.getByText('No collages yet').waitFor()
  await expect.poll(stored).toEqual([0, 0])
  expect(page.problems).toEqual([])
  await context.close()
})

test('collages of the preview do not appear in the real app', async () => {
  const { context, page, button } = await openCollage(1, { url: PREVIEW })
  await button('Back to my collages').tap()
  await button('Today, 1 photo').waitFor()
  await page.goto(REAL)
  await page.getByText('No collages yet').waitFor()
  await context.close()
})
