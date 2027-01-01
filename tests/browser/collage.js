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
