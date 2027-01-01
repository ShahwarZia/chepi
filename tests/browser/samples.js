import { readFileSync } from 'node:fs'

const NAMES = ['sunset', 'cake', 'tulips', 'cat', 'peak', 'harbour']

/** Turns the drawings in docs/sample into photos, as files for a file input. */
export async function samplePhotos(browser, count, { width = 1200, height = 1600 } = {}) {
  const page = await browser.newPage()
  const photos = []
  for (let index = 0; index < count; index++) {
    const name = NAMES[index % NAMES.length]
    const svg = readFileSync(new URL(`../../docs/sample/${name}.svg`, import.meta.url), 'utf8')
    const base64 = await page.evaluate(
      async ({ svg, width, height }) => {
        const image = new Image()
        image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`
        await image.decode()
        const canvas = new OffscreenCanvas(width, height)
        const scale = Math.max(width / image.width, height / image.height)
        const [w, h] = [image.width * scale, image.height * scale]
        canvas.getContext('2d').drawImage(image, (width - w) / 2, (height - h) / 2, w, h)
        const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 })
        return new Uint8Array(await blob.arrayBuffer()).toBase64()
      },
      { svg, width, height },
    )
    photos.push({ name: `${index + 1}-${name}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') })
  }
  await page.close()
  return photos
}

/** Playwright sends at most 50 MB at once, so large photos are chosen as files on disk. */
export async function pick(page, button, photos) {
  const chooser = page.waitForEvent('filechooser')
  await button.tap()
  await (await chooser).setFiles(photos)
}
