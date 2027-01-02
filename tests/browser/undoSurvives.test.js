import { afterAll, beforeAll, expect, test } from 'vitest'
import { difference, named, onScreen, openCollage as openTestCollage, openPhotos } from './collage.js'
import { launch, newPage, REAL } from './phone.js'
import { pick, samplePhotos } from './samples.js'

let browser
let photos
beforeAll(async () => {
  browser = await launch()
  photos = await samplePhotos(browser, 6)
})
afterAll(() => browser.close())

const openCollage = (count, options) => openTestCollage(browser, photos.slice(0, count), options)

/** The number of collages, of collages with steps, and of stored photos (three sizes each) */
const stored = (page) =>
  page.evaluate(async () => {
    const done = (request) => new Promise((resolve) => (request.onsuccess = () => resolve(request.result)))
    const database = await done(indexedDB.open('chepi:/chepi/'))
    const count = (name) => done(database.transaction(name).objectStore(name).count())
    const counts = [await count('collages'), await count('steps'), (await count('pictures')) / 3]
    database.close()
    return counts
  })

const changeSteps = (page, change) =>
  page.evaluate(async (change) => {
    const done = (request) => new Promise((resolve) => (request.onsuccess = () => resolve(request.result)))
    const database = await done(indexedDB.open('chepi:/chepi/'))
    const store = database.transaction('steps', 'readwrite').objectStore('steps')
    for (const { id, past, future } of await done(store.getAll())) {
      await done(store.put(change === 'broken' ? { id, past: [{ shape: '4:5' }, ...past], future } : { id, past: 7 }))
    }
    database.close()
  }, change)

async function removePhoto(button, name) {
  await button(name).tap()
  await button('Remove').tap()
}

const back = async (button) => {
  await button('Back to my collages').tap()
  await button('Pick photos').waitFor()
}

test('undo and redo continue after going back and after closing the app, also for a removed photo', async () => {
  const { context, page, button } = await openCollage(3)
  const first = await onScreen(page)
  await removePhoto(button, 'Photo 2')
  await button('Frames').tap()
  await button('Colour').tap()
  await button('Sage').tap()
  const last = await onScreen(page)
  await button('Undo').tap()
  await back(button)
  await expect.poll(() => stored(page)).toEqual([1, 1, 3])
  // It is new, so there is nothing to go back to.
  expect(await page.getByText('Changes saved.').count()).toBe(0)

  await button('Today, 2 photos').tap()
  await button('Frames').tap()
  await button('Redo').tap()
  expect(await button('Redo').isDisabled()).toBe(true)
  await button('Colour').tap()
  await page.waitForTimeout(300)
  expect(await difference(page, last, await onScreen(page))).toBeLessThan(0.5)
  // Closed directly after the change, without going back first
  await page.close()

  const { page: again } = await newPage(context)
  const press = named(again)
  await again.goto(REAL)
  await press('Today, 2 photos').tap()
  await press('Undo').tap()
  await press('Undo').tap()
  expect(await press('Undo').isDisabled()).toBe(true)
  await expect.poll(() => openPhotos(again).count()).toBe(3)
  await again.waitForTimeout(300)
  expect(await difference(again, first, await onScreen(again))).toBeLessThan(0.5)
  await press('Share').tap()
  await again.getByAltText('The finished collage').waitFor()
  expect(again.problems).toEqual([])
  await context.close()
})

test('"Discard changes" brings back the opened collage, and undo brings the changes back', async () => {
  const { context, page, button } = await openCollage(3)
  const message = page.getByText('Changes saved.')
  await back(button)
  // Looking at a collage is no change.
  await button('Today, 3 photos').tap()
  await button('Share').waitFor()
  await back(button)
  expect(await message.count()).toBe(0)

  await button('Today, 3 photos').tap()
  await expect.poll(() => openPhotos(page).count()).toBe(3)
  const opened = await onScreen(page)
  await removePhoto(button, 'Photo 1')
  await back(button)
  await message.waitFor()
  await button('Discard changes').tap()
  await button('Today, 3 photos').waitFor()
  expect(await message.count()).toBe(0)

  await button('Today, 3 photos').tap()
  await expect.poll(() => openPhotos(page).count()).toBe(3)
  await page.waitForTimeout(300)
  expect(await difference(page, opened, await onScreen(page))).toBeLessThan(0.5)
  await button('Undo').tap()
  await expect.poll(() => openPhotos(page).count()).toBe(2)
  await button('Undo').tap()
  await expect.poll(() => openPhotos(page).count()).toBe(3)
  await button('Redo').tap()
  expect(page.problems).toEqual([])
  await context.close()
})

test('the message leaves after 8 seconds and blocks nothing', async () => {
  const { context, page, button } = await openCollage(2)
  await back(button)
  await button('Today, 2 photos').tap()
  await removePhoto(button, 'Photo 1')
  await back(button)
  const message = page.getByText('Changes saved.')
  await message.waitFor()
  await page.waitForTimeout(6500)
  expect(await message.count()).toBe(1)
  await page.waitForTimeout(2000)
  expect(await message.count()).toBe(0)

  await button('Today, 1 photo').tap()
  await button('Undo').tap()
  await back(button)
  await message.waitFor()
  for (const name of ['Today, 2 photos', 'Menu for Today', 'Pick photos', 'Pick a layout']) {
    await button(name).tap({ trial: true })
  }
  // Another screen ends it.
  await button('Pick a layout').tap()
  await button('Back').tap()
  await button('Pick photos').waitFor()
  expect(await message.count()).toBe(0)
  await context.close()
})

test('the opened collage keeps its pictures while it can come back, even if no step needs them', async () => {
  const { context, page, button } = await openCollage(1)
  await button('Photo 1').tap()
  await pick(page, button('Replace'), [photos[1]])
  await expect.poll(() => button('Undo').isEnabled()).toBe(true)
  await back(button)
  await button('Today, 1 photo').tap()
  await expect.poll(() => openPhotos(page).count()).toBe(1)
  const opened = await onScreen(page)
  // The second photo is now only in an undone step, and the next change removes that one.
  await button('Undo').tap()
  await button('Frames').tap()
  await button('Shape').tap()
  await button('1:1').tap()
  await back(button)
  await page.waitForTimeout(500)
  expect(await stored(page)).toEqual([1, 1, 2])
  await button('Discard changes').tap()
  await expect.poll(() => page.getByText('Changes saved.').count()).toBe(0)
  await button('Today, 1 photo').tap()
  await expect.poll(() => openPhotos(page).count()).toBe(1)
  await page.waitForTimeout(300)
  expect(await difference(page, opened, await onScreen(page))).toBeLessThan(0.5)

  // The same without going back: then nothing needs the second photo.
  await button('Undo').tap()
  await button('Frames').tap()
  await button('Shape').tap()
  await button('9:16').tap()
  await back(button)
  await expect.poll(() => stored(page), { timeout: 12_000 }).toEqual([1, 1, 1])
  expect(page.problems).toEqual([])
  await context.close()
})

test('only the 5 collages changed last keep their steps, and a copy has none', async () => {
  const { context, page, button } = await openCollage(2)
  await removePhoto(button, 'Photo 1')
  await back(button)
  for (let count = 2; count <= 5; count++) {
    await pick(page, button('Pick photos'), photos.slice(0, 1))
    await button('Layout 1').tap()
    await button('Share').waitFor()
    await back(button)
  }
  await expect.poll(() => stored(page)).toEqual([5, 5, 6])
  // The copy is the sixth one. The steps of the oldest one go, together with the photo that only they needed.
  await button('Menu for Today').first().tap()
  await button('Copy').tap()
  await expect.poll(() => stored(page)).toEqual([6, 4, 5])
  await button('Today, 1 photo').first().tap()
  await button('Share').waitFor()
  expect(await button('Undo').isDisabled()).toBe(true)
  await back(button)

  for (let count = 6; count > 0; count--) {
    await button('Menu for Today').first().tap()
    await button('Delete').tap()
    await page.getByText('Delete this collage?').waitFor()
    await button('Delete').tap()
    await expect.poll(async () => (await stored(page))[0]).toBe(count - 1)
  }
  await expect.poll(() => stored(page)).toEqual([0, 0, 0])
  expect(page.problems).toEqual([])
  await context.close()
})

test.each(['broken', 'nothing'])('a collage opens without its steps if they cannot be read: %s', async (change) => {
  const { context, page, button } = await openCollage(2)
  await removePhoto(button, 'Photo 1')
  await back(button)
  await changeSteps(page, change)
  await button('Today, 1 photo').tap()
  await expect.poll(() => openPhotos(page).count()).toBe(1)
  expect(await button('Undo').isDisabled()).toBe(true)
  await back(button)
  // Steps that nobody can read do not stop the cleaning either.
  await changeSteps(page, change)
  await page.reload()
  await expect.poll(() => stored(page)).toEqual([1, 0, 1])
  expect(page.problems).toEqual([])
  await context.close()
})

test('without space, the steps of the other collages go first, and only then a message appears', async () => {
  const { context, page, button } = await openCollage(2)
  await removePhoto(button, 'Photo 1')
  await back(button)
  await pick(page, button('Pick photos'), photos.slice(0, 2))
  await button('Layout 1').tap()
  await button('Share').waitFor()
  await expect.poll(() => stored(page)).toEqual([2, 2, 4])
  // The phone is full as long as there is more than one list of steps or, later, always.
  await page.evaluate(() => {
    window.alwaysFull = false
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...values) {
      if (this.name === 'collages') {
        const { transaction } = this
        if (window.alwaysFull || !window.stepsDeleted) {
          Object.defineProperty(transaction, 'error', { value: new DOMException('Full', 'QuotaExceededError') })
          throw transaction.error
        }
      }
      return put.apply(this, values)
    }
    const remove = IDBObjectStore.prototype.delete
    IDBObjectStore.prototype.delete = function (...keys) {
      if (this.name === 'steps') window.stepsDeleted = true
      return remove.apply(this, keys)
    }
  })
  await removePhoto(button, 'Photo 2')
  // The steps of the other collage and the photo that only they needed are gone.
  await expect.poll(() => stored(page)).toEqual([2, 1, 3])
  expect(await button('OK').count()).toBe(0)

  await page.evaluate(() => (window.alwaysFull = true))
  await button('Undo').tap()
  await page.getByText('Your phone has no space left').waitFor()
  await page.evaluate(() => (window.alwaysFull = false))
  await button('OK').tap()
  await back(button)
  await button('Today, 2 photos').tap()
  await expect.poll(() => openPhotos(page).count()).toBe(2)
  await button('Redo').tap()
  await expect.poll(() => openPhotos(page).count()).toBe(1)
  expect(page.problems).toEqual([])
  await context.close()
})
