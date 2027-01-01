// A temporary page on the preview. It shows whether an iPhone draws the stickers correctly in a
// saved picture. It is removed before phase 7 is merged.
import { STICKERS, stickerUrl } from '../src/stickers/library'

type Placed = { name: string; x: number; y: number; size: number; angle: number }
type Sheet = { id: string; placed: Placed[] }

const WIDTH = 3000
const HEIGHT = 2400
const BACKGROUND = '#7d9cb0'
// Correct drawings stay below 4 in Chrome. Without the soft shades, many stickers are above 6.
const LIMIT = 6

const expected = import.meta.glob<string>('./expected/*.jpg', { query: '?url&no-inline', import: 'default', eager: true })

const sheets: Sheet[] = Object.entries(STICKERS).map(([id, names]) => ({
  id,
  placed: names.map((name, index) => ({
    name,
    x: 300 + (index % 5) * 600,
    y: 300 + Math.floor(index / 5) * 600,
    size: 480,
    angle: index % 2 ? 12 : -12,
  })),
}))
// A sticker can also be much larger than its file.
sheets.push({
  id: 'large',
  placed: [
    { name: 'cupcake', x: 800, y: 1200, size: 1350, angle: -12 },
    { name: 'red-heart', x: 2200, y: 1200, size: 1350, angle: 12 },
  ],
})

function byId(id: string): HTMLElement {
  const element = document.getElementById(id)
  if (!element) throw new Error(`No element ${id}`)
  return element
}

async function load(url: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}

/** As the editor shows it: an SVG with the stickers as images. */
function onScreen({ placed }: Sheet): string {
  const images = placed.map(
    ({ name, x, y, size, angle }) =>
      `<image href="${stickerUrl(name)}" x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" transform="rotate(${angle} ${x} ${y})"/>`,
  )
  return `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}"><rect width="100%" height="100%" fill="${BACKGROUND}"/>${images.join('')}</svg>`
}

/** As the app saves it: on a canvas, as a JPEG. */
async function saved({ placed }: Sheet): Promise<Blob> {
  const canvas = new OffscreenCanvas(WIDTH, HEIGHT)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No canvas')
  context.imageSmoothingQuality = 'high'
  context.fillStyle = BACKGROUND
  context.fillRect(0, 0, WIDTH, HEIGHT)
  for (const { name, x, y, size, angle } of placed) {
    const image = await load(stickerUrl(name))
    context.save()
    context.translate(x, y)
    context.rotate((angle * Math.PI) / 180)
    context.drawImage(image, -size / 2, -size / 2, size, size)
    context.restore()
  }
  return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 })
}

function pixels(image: HTMLImageElement, { x, y, size }: Placed): Uint8ClampedArray {
  const context = new OffscreenCanvas(80, 80).getContext('2d')
  if (!context) throw new Error('No canvas')
  const scale = image.naturalWidth / WIDTH
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, (x - size / 2) * scale, (y - size / 2) * scale, size * scale, size * scale, 0, 0, 80, 80)
  return context.getImageData(0, 0, 80, 80).data
}

/**
 * The difference in the worst part of a sticker, from 0 (same) to 255. A missing soft shade changes
 * only a part, so the average of the whole sticker would hide it.
 */
function difference(a: HTMLImageElement, b: HTMLImageElement, placed: Placed): number {
  const one = pixels(a, placed)
  const other = pixels(b, placed)
  // Signed sums, because tiny shifts of an edge cancel each other out within a part.
  const sums = new Float64Array(8 * 8 * 3)
  for (let i = 0; i < one.length; i++) {
    const channel = i % 4
    if (channel === 3) continue
    const pixel = Math.floor(i / 4)
    const part = Math.floor(Math.floor(pixel / 80) / 10) * 8 + Math.floor((pixel % 80) / 10)
    sums[part * 3 + channel]! += one[i]! - other[i]!
  }
  return Math.max(...sums.map(Math.abs)) / 100
}

function show(parent: HTMLElement, label: string, content: HTMLElement | string) {
  const text = document.createElement('p')
  text.textContent = label
  const figure = document.createElement('figure')
  if (typeof content === 'string') figure.innerHTML = content
  else figure.append(content)
  parent.append(text, figure)
}

async function run() {
  const differences: { name: string; value: number }[] = []
  const failed: string[] = []
  let slowest = 0
  for (const sheet of sheets) {
    const section = document.createElement('section')
    const title = document.createElement('h2')
    title.textContent = sheet.id[0]!.toUpperCase() + sheet.id.slice(1)
    section.append(title)
    byId('groups').append(section)
    show(section, 'On the screen', onScreen(sheet))
    try {
      const start = performance.now()
      const picture = await load(URL.createObjectURL(await saved(sheet)))
      slowest = Math.max(slowest, performance.now() - start)
      picture.dataset.sheet = sheet.id
      show(section, 'In the saved picture', picture)
      const wantedUrl = expected[`./expected/${sheet.id}.jpg`]
      if (!wantedUrl) throw new Error('no expected picture')
      const wanted = await load(wantedUrl)
      show(section, 'How it should look', wanted)
      for (const placed of sheet.placed) {
        const name = sheet.id === 'large' ? `${placed.name} (large)` : placed.name
        differences.push({ name, value: difference(picture, wanted, placed) })
      }
    } catch (error) {
      failed.push(`${sheet.id}: ${String(error)}`)
    }
  }
  differences.sort((a, b) => b.value - a.value)
  const wrong = differences.filter(({ value }) => value > LIMIT)
  byId('result').textContent = [
    wrong.length + failed.length === 0
      ? `Good: all ${differences.length} stickers look as they should.`
      : `Different: ${wrong.length} of ${differences.length} stickers.`,
    `Largest differences: ${differences.slice(0, 5).map(({ name, value }) => `${name} ${value.toFixed(1)}`).join(', ')}`,
    `Slowest group: ${Math.round(slowest)} ms`,
    ...failed.map((text) => `Failed: ${text}`),
  ].join('\n')
  document.body.dataset.done = 'true'
}

async function paste() {
  const result = byId('paste-result')
  document.getElementById('pasted')?.remove()
  try {
    const items = await navigator.clipboard.read()
    const types = items.flatMap((item) => item.types)
    const item = items.find((candidate) => candidate.types.includes('image/png'))
    if (!item) {
      result.textContent = `No PNG found. The clipboard has: ${types.join(', ') || 'nothing'}`
      return
    }
    const picture = await load(URL.createObjectURL(await item.getType('image/png')))
    picture.id = 'pasted'
    const { naturalWidth: width, naturalHeight: height } = picture
    const context = new OffscreenCanvas(100, 100).getContext('2d')
    if (!context) throw new Error('No canvas')
    context.drawImage(picture, 0, 0, 100, 100)
    const { data } = context.getImageData(0, 0, 100, 100)
    const clear = data.filter((value, index) => index % 4 === 3 && value < 10).length
    result.textContent = `${clear > 0 ? 'Good: transparent background' : 'Background is NOT transparent'}. ${width} x ${height}, ${types.join(', ')}`
    result.after(picture)
  } catch (error) {
    result.textContent = `Pasting failed: ${String(error)}`
  }
}

byId('paste').addEventListener('click', () => void paste())
void run()
