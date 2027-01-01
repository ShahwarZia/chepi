import { canvasSize, LONG_SIDE, type Shape } from '../model/canvas'
import type { Collage } from '../model/collage'
import { isText, stickerPlace, type TextSticker } from '../model/stickers'
import { stickerUrl } from '../stickers/library'
import { drawTextPicture } from '../text/drawTextPicture'
import { pictureArea, renderCollage } from './renderCollage'
import type { RenderAnswer, RenderTask } from './worker'

async function openSvg(name: string): Promise<HTMLImageElement> {
  // Browsers open an SVG only through an image element.
  const image = new Image()
  image.src = stickerUrl(name)
  await image.decode()
  return image
}

function drawTextSticker(sticker: TextSticker, shape: Shape): Promise<HTMLCanvasElement> {
  const place = stickerPlace(sticker, canvasSize(shape))
  return drawTextPicture(sticker.picture, place.frame, pictureArea(sticker, place))
}

/** The stickers from the library and the texts as pixels, as large as they are needed. */
async function drawOnPage({ stickers, shape }: Collage, signal: AbortSignal): Promise<Map<string, ImageBitmap>> {
  const bitmaps = new Map<string, ImageBitmap>()
  for (const sticker of stickers) {
    if (isText(sticker)) {
      const canvas = await drawTextSticker(sticker, shape)
      const bitmap = await createImageBitmap(canvas)
      signal.throwIfAborted()
      bitmaps.set(sticker.id, bitmap)
    }
    if (sticker.picture.kind !== 'library') continue
    // A worker cannot open SVGs.
    const image = await openSvg(sticker.picture.name)
    signal.throwIfAborted()
    bitmaps.set(sticker.id, drawSticker(image, stickerPlace(sticker, canvasSize(shape)).frame.width))
  }
  return bitmaps
}

function drawSticker(image: HTMLImageElement, wanted: number): ImageBitmap {
  const side = Math.min(LONG_SIDE, Math.ceil(wanted))
  const canvas = new OffscreenCanvas(side, side)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No canvas available')
  context.drawImage(image, 0, 0, side, side)
  return canvas.transferToImageBitmap()
}

/**
 * Makes the finished picture in a worker, so that gestures stay smooth. Stopping it through `signal`
 * ends the worker at once and frees its memory.
 */
export async function makePicture(
  collage: Collage,
  unsaved: Map<string, ArrayBuffer>,
  signal: AbortSignal,
): Promise<Blob> {
  const drawn = await drawOnPage(collage, signal)
  signal.throwIfAborted()
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  try {
    return await new Promise<Blob>((resolve, reject) => {
      const fail = () => reject(new Error('The picture could not be made'))
      signal.addEventListener('abort', fail, { once: true })
      worker.onerror = fail
      worker.onmessage = ({ data }: MessageEvent<RenderAnswer>) => (data ? resolve(data) : fail())
      const task: RenderTask = { collage, unsaved, drawn }
      worker.postMessage(task, [...drawn.values()])
    })
  } finally {
    worker.terminate()
  }
}

/** The same without a worker. The app stands still meanwhile, so this is only the second try. */
export function makePictureOnPage(
  collage: Collage,
  load: (pictureId: string) => Promise<ArrayBuffer | undefined>,
): Promise<Blob> {
  return renderCollage(collage, {
    load,
    fromPage: (sticker) => {
      if (isText(sticker)) return drawTextSticker(sticker, collage.shape)
      const { picture } = sticker
      if (picture.kind !== 'library') throw new Error('Not from the library')
      return openSvg(picture.name)
    },
  })
}
