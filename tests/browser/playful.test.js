import { afterAll, beforeAll, expect, test } from 'vitest'
import { named, onScreen, openCollage as openTestCollage, openPhotos } from './collage.js'
import { middleOf, moveBy, touch } from './gestures.js'
import { launch, newPage, newPhone, REAL } from './phone.js'
import { pick, samplePhotos } from './samples.js'

let browser
let photos
beforeAll(async () => {
  browser = await launch()
  photos = await samplePhotos(browser, 9)
})
afterAll(() => browser.close())

const openCollage = (count, options) => openTestCollage(browser, photos.slice(0, count), options)
const handlesOf = (page) => page.locator('.round-handle')
/** The outlines of all places, as they are drawn. */
const outlines = (page) =>
  page.locator('.stage .view > svg > clipPath path').evaluateAll((all) => all.map((one) => one.getAttribute('d')))

async function pointAt(page) {
  const box = await page.locator('.stage svg').first().boundingBox()
  return ([x, y]) => [box.x + box.width * x, box.y + box.height * y]
}

test('the handles look as decided, only in Frames, and one drag is one undo step', async () => {
  const { context, page, cdp, button } = await openCollage(5, { layout: 'Layout 4' })
  const handles = handlesOf(page)
  expect(await handles.count()).toBe(0)
  await button('Frames').tap()
  expect(await handles.count()).toBe(1)
  const look = await handles.first().evaluate((one) => {
    const { width, height, backgroundColor, boxShadow, borderRadius } = getComputedStyle(one, '::before')
    const touched = one.getBoundingClientRect()
    return { width, height, backgroundColor, boxShadow, borderRadius, touched: [touched.width, touched.height] }
  })
  expect(look).toEqual({
    width: '26px',
    height: '26px',
    backgroundColor: 'rgb(31, 29, 25)',
    boxShadow: 'rgb(255, 255, 255) 0px 0px 0px 2.5px',
    borderRadius: '50%',
    touched: [44, 44],
  })

  // The size of Centre
  const check = async (layout, by, moves) => {
    if (layout) await button(layout).tap()
    const before = await outlines(page)
    const from = await middleOf(handles.first())
    await moveBy(page, cdp, [from], by)
    const to = await middleOf(handles.first())
    // The app starts to move it after 6 px, the finger of the test counts from 7 px.
    expect(Math.abs(to[0] - from[0] - moves[0])).toBeLessThan(1.5)
    expect(Math.abs(to[1] - from[1] - moves[1])).toBeLessThan(1.5)
    expect(await outlines(page)).not.toEqual(before)
    await button('Undo').tap()
    expect(await outlines(page)).toEqual(before)
    await button('Redo').tap()
    expect(await outlines(page)).not.toEqual(before)
  }
  await check(null, [30, 0], [30, 0])
  await check('5 photos, layout 6', [-20, 0], [-20, 0])
  await check('5 photos, layout 7', [30, 0], [30, 0])
  await check('5 photos, layout 8', [35, 50], [35, 50])
  expect(page.problems).toEqual([])
  await context.close()
})

test('each end of a tilted line moves on its own, and the handles come before a sticker', async () => {
  const { context, page, cdp, button } = await openCollage(4, { layout: 'Layout 4' })
  await button('Stickers').tap()
  await button('Party').tap()
  await button('Balloon').tap()
  const at = await pointAt(page)
  await button('Frames').tap()
  const handles = handlesOf(page)
  expect(await handles.count()).toBe(6)
  const upper = await middleOf(handles.nth(2))
  await button('Stickers').tap()
  // The balloon lies exactly on the handle in the middle of the upper edge.
  await touch(page, cdp, [[at([0.5, 0.5]), upper]], { hold: 200 })
  await button('Frames').tap()
  await page.touchscreen.tap(...upper)
  expect(await button('Frames').getAttribute('aria-pressed')).toBe('true')

  const all = async () => {
    const places = []
    for (const handle of await handles.all()) places.push((await middleOf(handle))[0])
    return places
  }
  const before = await all()
  await moveBy(page, cdp, [upper], [-25, 0])
  const after = await all()
  expect(Math.abs(after[2] - before[2] + 25)).toBeLessThan(1.5)
  for (const other of [0, 1, 4, 5]) expect(after[other]).toBeCloseTo(before[other], 3)
  // Close to the lower end, the line still moves a tiny bit with its other end.
  expect(Math.abs(after[3] - before[3])).toBeLessThan(2)

  // It stops before the next line.
  await touch(page, cdp, [[await middleOf(handles.nth(2)), [5, upper[1]]]], { hold: 150 })
  const stopped = await all()
  expect(stopped[2]).toBeGreaterThan(before[0] + 25)
  expect(page.problems).toEqual([])
  await context.close()
})

test('a tap only counts inside the outline, the upper place gets it, and the selection follows the outline', async () => {
  const { context, page, button } = await openCollage(5, { layout: 'Layout 4' })
  const at = await pointAt(page)
  const selected = async () => {
    const pressed = page.locator('.stage .slot[aria-pressed="true"]')
    return (await pressed.count()) ? pressed.getAttribute('aria-label') : null
  }
  const tap = async (point) => {
    await page.touchscreen.tap(...at(point))
    return selected()
  }
  expect(await tap([0.5, 0.5])).toBe('Photo 1')
  expect(await page.locator('.selection path').first().getAttribute('d')).toBe((await outlines(page)).at(-1))
  // In the box of the diamond, but outside of it
  expect(await tap([0.28, 0.28])).toBe('Photo 2')
  expect(await tap([0.72, 0.28])).toBe('Photo 3')
  expect(await tap([0.28, 0.72])).toBe('Photo 4')
  expect(await tap([0.72, 0.72])).toBe('Photo 5')
  expect(await page.locator('.selection').count()).toBe(1)
  // On the line between them. With a mouse, because Chrome moves the tap of a finger to the nearest button.
  await page.mouse.click(...at([0.5, 0.1]))
  expect(await selected()).toBe(null)

  await tap([0.5, 0.5])
  const hrefs = () => openPhotos(page).evaluateAll((all) => all.map((one) => one.getAttribute('href')))
  // Cells first, because the diamond is drawn last
  const [two, three, four, five, one] = await hrefs()
  await button('Swap').tap()
  await page.touchscreen.tap(...at([0.1, 0.1]))
  expect(await hrefs()).toEqual([one, three, four, five, two])
  expect(page.problems).toEqual([])
  await context.close()
})

test('moving, zooming, removing, several photos and the plus work as in grids', async () => {
  const { context, page, cdp, button } = await openCollage(3, { layout: 'Layout 7' })
  const at = await pointAt(page)
  const crop = () => page.locator('.stage svg svg').last().getAttribute('viewBox')
  const before = await crop()
  const [x, y] = at([0.5, 0.5])
  await touch(page, cdp, [[[x - 15, y], [x - 40, y]], [[x + 15, y], [x + 40, y]]], { hold: 150 })
  const zoomed = await crop()
  expect(Number(zoomed.split(' ')[2])).toBeLessThan(Number(before.split(' ')[2]) * 0.7)
  await touch(page, cdp, [[[x, y], [x + 30, y + 30]]], { hold: 150 })
  expect(await crop()).not.toBe(zoomed)

  // Empty places: the plus is inside each of them, in Pictures and in Frames.
  await button('Frames').tap()
  await button('7 photos, layout 5').tap()
  const plus = page.locator('.stage .slot .photo svg')
  for (const mode of ['Frames', 'Pictures']) {
    await button(mode).tap()
    expect(await plus.count()).toBe(4)
    const reached = await plus.evaluateAll((all) =>
      all.map((one) => {
        const { x, y, width, height } = one.getBoundingClientRect()
        const corners = [[2, 2], [width - 2, 2], [2, height - 2], [width - 2, height - 2], [width / 2, height / 2]]
        return corners.every(([dx, dy]) => document.elementFromPoint(x + dx, y + dy)?.closest('.slot') === one.closest('.slot'))
      }),
    )
    expect(reached).toEqual([true, true, true, true])
  }
  await button('Frames').tap()
  const chooser = page.waitForEvent('filechooser')
  await page.touchscreen.tap(...(await middleOf(plus.nth(3))))
  await (await chooser).setFiles(photos.slice(3, 7))
  await expect.poll(() => openPhotos(page).count()).toBe(7)
  await button('Undo').tap()
  await expect.poll(() => openPhotos(page).count()).toBe(3)
  await button('Redo').tap()

  // Extra photos wait, and a waiting one goes into the heart.
  await button('5 photos, layout 6').tap()
  await page.getByText('2 photos waiting').waitFor()
  await button('Waiting photo 1').tap()
  const href = () => openPhotos(page).last().getAttribute('href')
  const old = await href()
  await page.touchscreen.tap(...at([0.5, 0.5]))
  expect(await href()).not.toBe(old)
  await button('Pictures').tap()
  await page.touchscreen.tap(...at([0.5, 0.5]))
  await button('Remove').tap()
  await expect.poll(() => openPhotos(page).count()).toBe(4)
  expect(page.problems).toEqual([])
  await context.close()
})

test('"Pick a layout" shows them after the grids, and a collage is the same after closing the app', async () => {
  const { context, page, cdp } = await newPhone(browser, { scale: 2 })
  const button = named(page)
  await page.goto(REAL)
  await button('Pick a layout').tap()
  await button('5 photos').tap()
  // Grids have no paths, Polaroids have a shadow.
  const kinds = await page.getByRole('button', { name: /^Layout/ }).evaluateAll((all) =>
    all.map((one) => (one.querySelector('filter') ? 'polaroids' : one.querySelector('path') ? 'new' : 'grid')),
  )
  expect(kinds).toEqual([...Array(3).fill('grid'), ...Array(5).fill('new'), 'polaroids'])
  await button('Layout 8').tap()
  await pick(page, button('Add a photo').first(), photos.slice(0, 5))
  await expect.poll(() => openPhotos(page).count()).toBe(5)
  await button('Frames').tap()
  const from = await middleOf(handlesOf(page))
  await touch(page, cdp, [[from, [from[0] - 60, from[1] + 40]]], { hold: 150 })
  const before = await outlines(page)
  await page.close()

  const { page: again } = await newPage(context)
  await again.goto(REAL)
  await named(again)('Today, 5 photos').tap()
  await expect.poll(() => openPhotos(again).count()).toBe(5)
  expect(await outlines(again)).toEqual(before)
  await named(again)('Undo').tap()
  expect(await outlines(again)).not.toEqual(before)
  expect(again.problems).toEqual([])
  await context.close()
})

test.each([
  ['Centre', 'Layout 4'],
  ['Slanted', 'Layout 6'],
])('dragging is smooth with 9 photos: %s', async (_, layout) => {
  const { context, page, cdp, button } = await openCollage(9, { scale: 3, layout })
  await button('Frames').tap()
  await button('Borders').tap()
  await page.getByRole('slider', { name: 'Corners' }).fill('50')
  const [x, y] = await middleOf(handlesOf(page).first())
  await page.evaluate(() => {
    window.pauses = []
    let last = performance.now()
    const frame = (now) => {
      window.pauses.push(now - last)
      last = now
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
  await touch(page, cdp, [[[x, y], [x + 50, y]]], { steps: 60 })
  const pauses = (await page.evaluate(() => window.pauses)).sort((a, b) => a - b)
  const [middle, longest] = [pauses[Math.floor(pauses.length / 2)], pauses.at(-1)]
  console.log(`${layout}: usual pause ${Math.round(middle)} ms, longest ${Math.round(longest)} ms`)
  expect(middle).toBeLessThan(40)
  expect(longest).toBeLessThan(150)
  expect(page.problems).toEqual([])
  await context.close()
})

test('Hearts use the even pattern and do not follow the handles', async () => {
  const { context, page, cdp, button } = await openCollage(5, { layout: 'Layout 4' })
  await button('Frames').tap()
  await button('Pattern').tap()
  await button('Hearts').tap()
  const path = () => page.locator('.stage .background path').getAttribute('d')
  const before = await path()
  await moveBy(page, cdp, [await middleOf(handlesOf(page))], [25, 0])
  expect(await path()).toBe(before)
  await button('Layout').tap()
  await button('5 photos, layout 9').tap()
  expect(await path()).toBe(before)
  await button('5 photos, layout 1').tap()
  expect(await path()).not.toBe(before)
  await onScreen(page)
  expect(page.problems).toEqual([])
  await context.close()
})
