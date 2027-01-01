import { expect } from 'vitest'
import { newPhone, REAL } from './phone.js'
import { pick } from './samples.js'

export const named = (page) => (name) => page.getByRole('button', { name, exact: true })
export const openPhotos = (page) => page.locator('.stage image')

export async function openCollage(browser, photos, { scale = 1, layout = 'Layout 1', url = REAL } = {}) {
  const phone = await newPhone(browser, { scale })
  const button = named(phone.page)
  await phone.page.goto(url)
  await pick(phone.page, button('Pick photos'), photos)
  await button(layout).tap()
  await expect.poll(() => openPhotos(phone.page).count()).toBe(photos.length)
  await button('Share').waitFor()
  return { ...phone, button }
}

/** The collage as it is on the screen, with the place of its edges in the screenshot. */
export async function onScreen(page) {
  const { x, y, width, height } = await page.locator('.stage svg').first().boundingBox()
  const scale = await page.evaluate(() => devicePixelRatio)
  const box = [x, y, width, height].map((side) => side * scale)
  return { base64: (await page.screenshot()).toString('base64'), box }
}

/**
 * How different a picture is from the screen: the average over all pixels, from 0 (same) to 255.
 * Edges of the collage can lie between two pixels, and Chrome then moves it by up to one pixel.
 * That says nothing about the collage, so the best of a few tiny shifts counts.
 */
export function difference(page, screen, other) {
  return page.evaluate(
    async ([screen, other]) => {
      const width = 300
      const height = Math.round((screen.box[3] / screen.box[2]) * width)
      const open = ({ base64 }) => createImageBitmap(new Blob([Uint8Array.fromBase64(base64)]))
      const pixels = (bitmap, [x, y, w, h], shiftX = 0, shiftY = 0) => {
        const context = new OffscreenCanvas(width, height).getContext('2d')
        context.imageSmoothingQuality = 'high'
        context.drawImage(bitmap, x + shiftX, y + shiftY, w, h, 0, 0, width, height)
        return context.getImageData(0, 0, width, height).data
      }
      const [a, b] = await Promise.all([open(screen), open(other)])
      const wanted = pixels(b, other.box ?? [0, 0, b.width, b.height])
      const shifts = [-0.5, 0, 0.5]
      const results = shifts.flatMap((x) =>
        shifts.map((y) => pixels(a, screen.box, x, y).reduce((sum, value, i) => sum + Math.abs(value - wanted[i]), 0)),
      )
      return Math.min(...results) / (width * height * 3)
    },
    [screen, other],
  )
}

export async function savedPicture(page) {
  const picture = page.getByAltText('The finished collage')
  await picture.waitFor()
  return picture.evaluate(async (image) => {
    await image.decode()
    const blob = await (await fetch(image.src)).blob()
    return {
      type: blob.type,
      width: image.naturalWidth,
      height: image.naturalHeight,
      base64: new Uint8Array(await blob.arrayBuffer()).toBase64(),
    }
  })
}

/**
 * How many percent of the pixels are clearly different, in the size of the screen. The average difference
 * says too little here: thin lines are always blurred differently, and hearts and stars are almost equal.
 */
export function wrongPixels(page, screen, saved) {
  return page.evaluate(
    async ([{ base64, box }, saved]) => {
      const [x, y, width, height] = box.map(Math.round)
      const pixels = async (base64, draw) => {
        const context = new OffscreenCanvas(width, height).getContext('2d')
        context.imageSmoothingQuality = 'high'
        draw(context, await createImageBitmap(new Blob([Uint8Array.fromBase64(base64)])))
        return context.getImageData(0, 0, width, height).data
      }
      const wanted = await pixels(saved.base64, (context, bitmap) => context.drawImage(bitmap, 0, 0, width, height))
      const results = []
      // Chrome moves a collage by up to one pixel if its edge lies between two pixels.
      for (const [left, top] of [0, -1, 1].flatMap((left) => [0, -1, 1].map((top) => [left, top]))) {
        const found = await pixels(base64, (context, bitmap) => context.drawImage(bitmap, -x - left, -y - top))
        let wrong = 0
        for (let i = 0; i < found.length; i += 4) {
          const sum = [0, 1, 2].reduce((sum, color) => sum + Math.abs(found[i + color] - wanted[i + color]), 0)
          if (sum / 3 > 90) wrong++
        }
        results.push((wrong / (width * height)) * 100)
      }
      return Math.min(...results)
    },
    [screen, saved],
  )
}
