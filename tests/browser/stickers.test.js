import { afterAll, beforeAll, expect, test } from 'vitest'
import { middleOf, touch } from './gestures.js'
import { launch, newPage, newPhone, ORIGIN, REAL } from './phone.js'
import { pick, samplePhotos } from './samples.js'

let browser
let photos
beforeAll(async () => {
  browser = await launch()
  photos = await samplePhotos(browser, 2)
})
afterAll(() => browser.close())

async function openStickers() {
  const phone = await newPhone(browser)
  const { page } = phone
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page.goto(REAL)
  await pick(page, button('Pick photos'), photos)
  await button('Layout 1').tap()
  await button('Share').waitFor()
  await button('Stickers').tap()
  await button('Party').tap()
  const canvas = await page.locator('.stage svg').first().boundingBox()
  return { ...phone, button, canvas, stickers: () => stickersOf(page) }
}

/** All stickers from the back to the front: centre and width in pixels, angle in degrees. */
function stickersOf(page) {
  return page.evaluate(() => {
    const svg = document.querySelector('.stage svg')
    const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width
    return [...svg.querySelectorAll(':scope > image')].map((image) => {
      const [angle, x, y] = image.getAttribute('transform').match(/-?[\d.]+(e-?\d+)?/g).map(Number)
      const [width, height] = ['width', 'height'].map((side) => image.getAttribute(side) * scale)
      return { angle, x: x * scale, y: y * scale, width, height, href: image.getAttribute('href') }
    })
  })
}

/** A red circle as a PNG, or without transparency as a JPEG. Each `number` up to 25 looks different. */
async function picture(page, type, number = 0) {
  const base64 = await page.evaluate(async ([type, number]) => {
    const canvas = new OffscreenCanvas(600, 300)
    const context = canvas.getContext('2d')
    context.fillStyle = '#ff0000'
    context.ellipse(300, 150, 290, 140, 0, 0, 7)
    context.fill()
    context.fillStyle = '#0000ff'
    context.fillRect(100 + (number % 5) * 80, 60 + Math.floor(number / 5) * 35, 60, 30)
    const blob = await canvas.convertToBlob({ type })
    return new Uint8Array(await blob.arrayBuffer()).toBase64()
  }, [type, number])
  return { name: 'picture', mimeType: type, buffer: Buffer.from(base64, 'base64') }
}

test('add, move, resize, delete and undo', async () => {
  const { context, page, cdp, button, canvas, stickers } = await openStickers()
  await button('Balloon').tap()
  const [start] = await stickers()
  expect(start.width).toBeCloseTo(canvas.width * 0.22, 0)
  expect(start.href).toContain('balloon')

  const at = ({ x, y }) => [canvas.x + x, canvas.y + y]
  const [x, y] = at(start)
  await touch(page, cdp, [[[x, y], [x - 80, y - 90]]], { steps: 30, hold: 200 })
  const [moved] = await stickers()
  expect(Math.abs(moved.x - start.x + 80)).toBeLessThan(8)
  expect(moved.width).toBe(start.width)

  // Two fingers, far away from the selected sticker
  const [fx, fy] = [canvas.x + canvas.width / 2, canvas.y + canvas.height - 60]
  await touch(page, cdp, [[[fx - 20, fy], [fx - 40, fy]], [[fx + 20, fy], [fx + 40, fy]]], { hold: 200 })
  const [larger] = await stickers()
  expect(larger.width / moved.width).toBeGreaterThan(1.5)
  expect(Math.hypot(larger.x - moved.x, larger.y - moved.y)).toBeLessThan(2)

  // The corner handle
  const [hx, hy] = await middleOf(page.locator('.turn'))
  const [cx, cy] = at(larger)
  await touch(page, cdp, [[[hx, hy], [cx + (hx - cx) * 0.6, cy + (hy - cy) * 0.6]]], { hold: 200 })
  const [smaller] = await stickers()
  expect(smaller.width / larger.width).toBeCloseTo(0.6, 1)

  await button('Delete sticker').tap()
  expect(await stickers()).toEqual([])
  expect(await page.locator('.selection').count()).toBe(0)
  await button('Undo').tap()
  expect(await stickers()).toEqual([smaller])
  for (let step = 0; step < 4; step++) await button('Undo').tap()
  expect(await stickers()).toEqual([])
  expect(await button('Undo').isDisabled()).toBe(true)
  expect(page.problems).toEqual([])
  await context.close()
})

test('a drag only moves the things of the open mode, and a tap brings a sticker to the front', async () => {
  const { context, page, cdp, button, canvas, stickers } = await openStickers()
  await button('Balloon').tap()
  await button('Love').tap()
  await button('Red heart').tap()
  const middle = [canvas.x + canvas.width / 2, canvas.y + canvas.height / 2]
  // Away from both, so that no button of the heart is in the way. Then beside the heart, still on the balloon.
  await page.touchscreen.tap(canvas.x + 40, canvas.y + 40)
  await page.touchscreen.tap(middle[0] - 25, middle[1] - 25)
  await expect.poll(async () => (await stickers()).at(-1).href).toContain('balloon')
  const before = await stickers()

  const photo = () => page.locator('.stage svg svg').first().getAttribute('viewBox')
  const photoBefore = await photo()
  // Away from the stickers, nothing moves and nothing is selected any more.
  const corner = [canvas.x + 40, canvas.y + 40]
  await touch(page, cdp, [[corner, [corner[0] + 60, corner[1]]]], { hold: 200 })
  expect(await photo()).toBe(photoBefore)
  await page.touchscreen.tap(...corner)
  await expect.poll(() => page.locator('.selection').count()).toBe(0)

  // In Pictures mode, a finger on a sticker moves the photo below.
  await button('Pictures').tap()
  const from = [middle[0] - 20, middle[1]]
  await touch(page, cdp, [[from, [from[0] - 40, from[1]]]], { hold: 200 })
  expect(await photo()).not.toBe(photoBefore)
  expect(await stickers()).toEqual(before)
  // Only a tap changes the mode.
  expect(await button('Pictures').getAttribute('aria-pressed')).toBe('true')
  expect(page.problems).toEqual([])
  await context.close()
})

test('cut-outs: pasted or chosen, transparent, and still there later', async () => {
  const { context, page, button, stickers } = await openStickers()
  await button('Custom').tap()
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: ORIGIN })
  await page.evaluate(() => navigator.clipboard.writeText('only text'))
  await button('Paste').tap()
  await page.getByText('There is no cut-out to paste.').waitFor()
  await button('OK').tap()

  const png = await picture(page, 'image/png')
  await page.evaluate(async (base64) => {
    const blob = new Blob([Uint8Array.fromBase64(base64)], { type: 'image/png' })
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
  }, png.buffer.toString('base64'))
  await button('Paste').tap()
  await expect.poll(async () => (await stickers()).length).toBe(1)
  await pick(page, button('Photos'), [png])
  await expect.poll(async () => (await stickers()).length).toBe(2)
  const [pasted] = await stickers()
  expect(pasted.width / pasted.height).toBeCloseTo(2, 1)

  await pick(page, button('Photos'), [await picture(page, 'image/jpeg')])
  await page.getByText('This picture has no transparent background.').waitFor()
  await button('OK').tap()
  expect((await stickers()).length).toBe(2)

  // Closed and cleaned up, then opened again
  await button('Back to my collages').tap()
  await button('Today, 2 photos').waitFor()
  await page.waitForTimeout(500)
  await page.close()
  const { page: again } = await newPage(context)
  const named = (name) => again.getByRole('button', { name, exact: true })
  await again.goto(REAL)
  await named('Today, 2 photos').tap()
  await expect.poll(async () => (await stickersOf(again)).filter(({ href }) => href).length).toBe(2)

  // The corner of the cut-out is transparent, its middle is red. Both are true in the saved picture.
  const [, top] = await stickersOf(again)
  const width = await again.locator('.stage svg').first().evaluate((svg) => svg.getBoundingClientRect().width)
  await named('Share').tap()
  const saved = again.getByAltText('The finished collage')
  await saved.waitFor()
  // Checked here, because Chrome warns about the way this test reads the pixels below.
  expect(again.problems).toEqual([])
  const colors = await saved.evaluate(async (image, points) => {
    await image.decode()
    const context = new OffscreenCanvas(image.naturalWidth, image.naturalHeight).getContext('2d')
    context.drawImage(image, 0, 0)
    return points.map(([x, y]) => [
      ...context.getImageData(Math.round(x * image.naturalWidth), Math.round(y * image.naturalWidth), 1, 1).data,
    ])
  }, [
    [top.x / width, top.y / width],
    [(top.x + top.width / 2 - 3) / width, (top.y + top.height / 2 - 3) / width],
  ])
  expect(colors[0][0]).toBeGreaterThan(240)
  expect(colors[0][1]).toBeLessThan(20)
  const isRed = ([red, green]) => red > 200 && green < 60
  const isBlack = ([red, green, blue]) => red + green + blue < 30
  expect(isRed(colors[1]) || isBlack(colors[1])).toBe(false)
  await context.close()
})

test('stickers work without internet', async () => {
  const { context, page, button, stickers } = await openStickers()
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await context.setOffline(true)
  await button('Food').tap()
  await button('Cupcake').tap()
  expect((await stickers())[0].href).toContain('cupcake')
  await button('Share').tap()
  await page.getByAltText('The finished collage').waitFor()
  expect(page.problems).toEqual([])
  await context.close()
})

/** The number of stored pictures (three sizes each) and of imported stickers */
const stored = (page) =>
  page.evaluate(async () => {
    const done = (request) => new Promise((resolve) => (request.onsuccess = () => resolve(request.result)))
    const database = await done(indexedDB.open('chepi:/chepi/'))
    const store = (name) => database.transaction(name).objectStore(name)
    const counts = [(await done(store('pictures').count())) / 3, await done(store('imported').count())]
    database.close()
    return counts
  })

async function deleteCollage(page, button) {
  await button('Back to my collages').tap()
  await button('Menu for Today').tap()
  await button('Delete').tap()
  await page.getByText('Delete this collage?').waitFor()
  await button('Delete').tap()
  await page.getByText('No collages yet').waitFor()
}

test('imported stickers can be used in other collages, also after their collage was deleted', async () => {
  const { context, page, button, stickers } = await openStickers()
  await button('Custom').tap()
  await pick(page, button('Photos'), [await picture(page, 'image/png')])
  await button('Your cut-out 1').waitFor()
  await deleteCollage(page, button)
  await expect.poll(() => stored(page)).toEqual([1, 1])

  await page.reload()
  await pick(page, button('Pick photos'), photos)
  await button('Layout 1').tap()
  await button('Share').waitFor()
  await button('Stickers').tap()
  await button('Custom').tap()
  await button('Your cut-out 1').tap()
  await expect.poll(async () => (await stickers())[0]?.href).toContain('blob:')
  await button('Share').tap()
  await page.getByAltText('The finished collage').waitFor()
  expect(page.problems).toEqual([])
  await context.close()
})

test('the last 20 imported stickers are kept, older ones leave no pictures behind', async () => {
  const { context, page, button } = await openStickers()
  await button('Custom').tap()
  for (let count = 1; count <= 21; count++) {
    await pick(page, button('Photos'), [await picture(page, 'image/png', count)])
    await expect.poll(async () => (await stored(page))[1]).toBe(count)
  }
  await button('Your cut-out 20').waitFor()
  expect(await button('Your cut-out 21').count()).toBe(0)
  // While a collage uses the oldest one, its picture stays.
  await button('Back to my collages').tap()
  await expect.poll(() => stored(page)).toEqual([23, 20])
  await button('Today, 2 photos').tap()
  await deleteCollage(page, button)
  await expect.poll(() => stored(page)).toEqual([20, 20])
  await context.close()
})

test.each([1, 2, 3, 4])('storage of version %s is brought up to date, and older cut-outs are in Custom', async (version) => {
  const { context, page, button } = await openStickers()
  await button('Custom').tap()
  await pick(page, button('Photos'), [await picture(page, 'image/png')])
  await button('Your cut-out 1').waitFor()
  // Another page of the same address, so that the app does not hold the storage open
  await page.goto(`${REAL}icon.svg`)
  await page.evaluate(async (version) => {
    const done = (request) => new Promise((resolve) => (request.onsuccess = () => resolve(request.result)))
    const name = 'chepi:/chepi/'
    const now = await done(indexedDB.open(name))
    const read = (store, what) => done(now.transaction(store).objectStore(store)[what]())
    const collages = await read('collages', 'getAll')
    const [keys, pictures] = [await read('pictures', 'getAllKeys'), await read('pictures', 'getAll')]
    const imported = await read('imported', 'getAll')
    now.close()
    await done(indexedDB.deleteDatabase(name))
    const request = indexedDB.open(name, version)
    request.onupgradeneeded = () => {
      const collageStore = request.result.createObjectStore('collages', { keyPath: 'id' })
      const pictureStore = request.result.createObjectStore('pictures')
      // Versions 1 to 3 saved a copy of every photo inside the collage.
      const copy = version < 4 && { full: pictures[0], screen: pictures[0], small: pictures[0] }
      for (const { collage, ...rest } of collages) {
        collageStore.put({ ...rest, collage: { ...collage, slots: collage.slots.map((photo) => ({ ...photo, ...copy })) } })
      }
      keys.forEach((key, index) => pictureStore.put(pictures[index], key))
      if (version < 2) return
      const importedStore = request.result.createObjectStore('imported', { keyPath: 'id' })
      for (const sticker of imported) importedStore.put(sticker)
      if (version >= 3) request.result.createObjectStore('recent', { keyPath: 'key' })
    }
    ;(await done(request)).close()
  }, version)
  // Chrome looks for a page icon on the picture page. That is no problem of the app.
  page.problems.length = 0
  await page.goto(REAL)
  await button('Today, 2 photos').tap()
  await button('Stickers').tap()
  await button('Custom').tap()
  await button('Your cut-out 1').waitFor()
  expect(await stored(page)).toEqual([3, 1])
  expect(await page.locator('.stage image').count()).toBe(3)
  const photoKeys = await page.evaluate(async () => {
    const done = (request) => new Promise((resolve) => (request.onsuccess = () => resolve(request.result)))
    const database = await done(indexedDB.open('chepi:/chepi/'))
    const [stored] = await done(database.transaction('collages').objectStore('collages').getAll())
    database.close()
    return stored.collage.slots.map((photo) => Object.keys(photo).sort().join())
  })
  expect(new Set(photoKeys)).toEqual(new Set(['centerX,centerY,height,id,width,zoom']))
  expect(page.problems).toEqual([])
  await context.close()
})

test('recent stickers: newest first, each once, in every collage and after closing the app', async () => {
  const { context, page, button, stickers } = await openStickers()
  const names = (from) => from.locator('.choices .sticker').evaluateAll((all) => all.map((one) => one.ariaLabel))
  await button('Recent').tap()
  await page.getByText('Stickers you use appear here.').waitFor()
  await button('Party').tap()
  // Only in the menu, because the stickers on the collage have the same names
  const tile = (name) => page.locator('.choices').getByRole('button', { name, exact: true })
  for (const name of ['Balloon', 'Crown', 'Balloon']) await tile(name).tap()
  await button('Custom').tap()
  await pick(page, button('Photos'), [await picture(page, 'image/png')])
  await button('Your cut-out 1').waitFor()
  await button('Recent').tap()
  await expect.poll(() => names(page)).toEqual(['Your cut-out 1', 'Balloon', 'Crown'])

  // Nothing moves away under the finger.
  await tile('Crown').tap()
  await tile('Crown').tap()
  expect((await stickers()).length).toBe(6)
  await page.waitForTimeout(300)
  expect(await names(page)).toEqual(['Your cut-out 1', 'Balloon', 'Crown'])
  await deleteCollage(page, button)
  await page.close()

  const { page: again } = await newPage(context)
  const named = (name) => again.getByRole('button', { name, exact: true })
  await again.goto(REAL)
  await pick(again, named('Pick photos'), photos)
  await named('Layout 1').tap()
  await named('Share').waitFor()
  await named('Stickers').tap()
  // It opens in Recent.
  await expect.poll(() => names(again)).toEqual(['Crown', 'Your cut-out 2', 'Balloon'])
  await named('Your cut-out 2').tap()
  await expect.poll(async () => (await stickersOf(again))[0]?.href).toContain('blob:')
  expect(again.problems).toEqual([])
  await context.close()
})

test('a cut-out stays stored while it is only in Recent, and is deleted afterwards', async () => {
  const { context, page, button } = await openStickers()
  const png = await picture(page, 'image/png')
  await button('Custom').tap()
  await pick(page, button('Photos'), [png])
  await expect.poll(async () => (await stored(page))[1]).toBe(1)
  // Ends its time in Custom without 20 more imports
  await page.evaluate(async () => {
    const done = (request) => new Promise((resolve) => (request.onsuccess = () => resolve(request.result)))
    const database = await done(indexedDB.open('chepi:/chepi/'))
    await done(database.transaction('imported', 'readwrite').objectStore('imported').clear())
    database.close()
  })
  await deleteCollage(page, button)
  await page.waitForTimeout(300)
  expect(await stored(page)).toEqual([1, 0])

  // 20 other stickers push it out of Recent.
  await pick(page, button('Pick photos'), photos)
  await button('Layout 1').tap()
  await button('Share').waitFor()
  await button('Stickers').tap()
  await button('Party').tap()
  for (const sticker of await page.locator('.choices .sticker').all()) await sticker.tap()
  await button('Recent').tap()
  await expect.poll(() => page.locator('.choices .sticker').count()).toBe(20)
  await deleteCollage(page, button)
  await expect.poll(() => stored(page)).toEqual([0, 0])
  await context.close()
})

test('a cut-out dropped on the collage lies there, in every mode', async () => {
  const { context, page, button, canvas, stickers } = await openStickers()
  const drop = async (selector, type, x, y) => {
    const file = await picture(page, type)
    return page.evaluate(
      ([selector, type, base64, clientX, clientY]) => {
        const dataTransfer = new DataTransfer()
        dataTransfer.items.add(new File([Uint8Array.fromBase64(base64)], 'cut-out', { type }))
        const send = (name) =>
          document
            .querySelector(selector)
            .dispatchEvent(new DragEvent(name, { dataTransfer, clientX, clientY, bubbles: true, cancelable: true }))
        return [send('dragover'), send('drop')]
      },
      [selector, type, file.buffer.toString('base64'), x, y],
    )
  }
  for (const [index, mode] of ['Pictures', 'Frames', 'Stickers'].entries()) {
    await button(mode).tap()
    const [x, y] = [80 + index * 60, 100 + index * 80]
    // False means that the browser does not open the file itself.
    expect(await drop('.stage svg', 'image/png', canvas.x + x, canvas.y + y)).toEqual([false, false])
    await expect.poll(async () => (await stickers()).length).toBe(index + 1)
    const last = (await stickers()).at(-1)
    // The browser only tells whole pixels.
    expect(Math.hypot(last.x - x, last.y - y)).toBeLessThan(1)
  }
  expect(await drop('.panel', 'image/png', 200, 750)).toEqual([false, false])
  await drop('.stage svg', 'image/jpeg', canvas.x + 50, canvas.y + 50)
  await page.getByText('This picture has no transparent background.').waitFor()
  expect((await stickers()).length).toBe(3)
  await button('Undo').tap()
  expect((await stickers()).length).toBe(2)
  expect(page.problems).toEqual([])
  await context.close()
})

test('the same cut-out is stored and listed only once', async () => {
  const { context, page, button, stickers } = await openStickers()
  await button('Custom').tap()
  const [first, second] = [await picture(page, 'image/png', 1), await picture(page, 'image/png', 2)]
  // The same pixels in another file: a comment directly before the end
  const text = Buffer.from('00000008744558746100626364656667f0e1d2c3', 'hex')
  const data = text.subarray(4, 16)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE((await import('node:zlib')).crc32(data))
  const comment = Buffer.concat([text.subarray(0, 16), crc])
  const again = { ...first, buffer: Buffer.concat([first.buffer.subarray(0, -12), comment, first.buffer.subarray(-12)]) }
  for (const [index, file] of [first, first, second, again].entries()) {
    await pick(page, button('Photos'), [file])
    await expect.poll(async () => (await stickers()).filter(({ href }) => href).length).toBe(index + 1)
  }
  const all = (await stickers()).map(({ href }) => href)
  expect(all).toEqual([all[0], all[0], all[2], all[0]])
  expect(all[2]).not.toBe(all[0])
  // Two photos and two cut-outs
  await expect.poll(() => stored(page)).toEqual([4, 2])
  await button('Your cut-out 2').waitFor()
  expect(await button('Your cut-out 3').count()).toBe(0)
  await button('Recent').tap()
  await expect.poll(() => page.locator('.choices .sticker').count()).toBe(2)

  // Also in another collage, after the app was closed
  await page.reload()
  await pick(page, button('Pick photos'), photos)
  await button('Layout 1').tap()
  await button('Share').waitFor()
  await button('Stickers').tap()
  await button('Custom').tap()
  await pick(page, button('Photos'), [second])
  await expect.poll(async () => (await stickers())[0]?.href).toContain('blob:')
  expect((await stored(page))[1]).toBe(2)
  expect(page.problems).toEqual([])
  await context.close()
})
