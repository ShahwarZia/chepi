import { canvasSize, type Rect } from '../model/canvas'
import { backgroundPaths } from '../model/borderShapes'
import { type Collage, collagePlaces, cornerRadius, drawOrder, isGrid, stickerPlaces } from '../model/collage'
import { pathOf } from '../model/outline'
import { patternArea, secondColor } from '../model/patterns'
import { placeInMiddle, visibleRect } from '../model/placement'
import { centerOf, type Place, POLAROID, turn } from '../model/polaroids'
import type { Sticker } from '../model/stickers'
import { drawText } from '../model/text'
import { toBlob } from '../photos/toBlob'

const QUALITY = 0.92

function turnCanvas(context: OffscreenCanvasRenderingContext2D, { frame, angle }: Place) {
  const center = centerOf(frame)
  context.translate(center.x, center.y)
  context.rotate((angle * Math.PI) / 180)
  context.translate(-center.x, -center.y)
}

function drawPaper(context: OffscreenCanvasRenderingContext2D, { frame, angle }: Place) {
  const { offset, blur, color, opacity } = POLAROID.shadow
  context.fillStyle = POLAROID.color
  context.shadowColor = `${color}${Math.round(opacity * 255).toString(16)}`
  // A canvas measures the blur twice as large as SVG, and it does not turn the shadow.
  context.shadowBlur = blur * frame.width * 2
  const { x, y } = turn({ x: 0, y: offset * frame.width }, { x: 0, y: 0 }, angle)
  context.shadowOffsetX = x
  context.shadowOffsetY = y
  context.fillRect(frame.x, frame.y, frame.width, frame.height)
  context.shadowColor = 'transparent'
}

/** Where the pictures come from. The collage itself only has their names. */
export type Sources = {
  /** A photo or an own sticker, in full size */
  load: (pictureId: string) => Promise<ArrayBuffer | undefined>
  /** A sticker from the library or a text. Only the page can draw these, not a worker. */
  fromPage: (sticker: Sticker) => Promise<CanvasImageSource>
}

/** The area of the picture of a sticker. Some letters reach a little over the frame of their text. */
export function pictureArea({ picture }: Sticker, { frame }: Place): Rect {
  if (picture.kind !== 'text') return frame
  const margin = drawText(picture, frame).fontSize / 2
  return {
    x: frame.x - margin,
    y: frame.y - margin,
    width: frame.width + 2 * margin,
    height: frame.height + 2 * margin,
  }
}

async function openSticker(sticker: Sticker, { load, fromPage }: Sources): Promise<CanvasImageSource> {
  if (sticker.picture.kind !== 'own') return fromPage(sticker)
  const png = await load(sticker.picture.id)
  if (!png) throw new Error('A sticker is missing')
  return createImageBitmap(toBlob(png))
}

async function drawBackground(context: OffscreenCanvasRenderingContext2D, { shape, style, arrangement }: Collage, { load }: Sources) {
  const { width, height } = canvasSize(shape)
  context.fillStyle = style.color
  context.fillRect(0, 0, width, height)
  if (style.photo) {
    const jpeg = await load(style.photo.id)
    if (!jpeg) throw new Error('The photo of the background is missing')
    const bitmap = await createImageBitmap(toBlob(jpeg))
    const { x, y, ...part } = visibleRect(placeInMiddle(style.photo), { width, height })
    const source = [x * bitmap.width, y * bitmap.height, part.width * bitmap.width, part.height * bitmap.height] as const
    context.drawImage(bitmap, ...source, 0, 0, width, height)
    bitmap.close()
  }
  if (style.pattern) {
    const area = patternArea(shape)
    context.save()
    context.scale(width / area.width, height / area.height)
    context.fillStyle = context.strokeStyle = secondColor(style.color)
    for (const { d, opacity, lineWidth } of backgroundPaths(isGrid(arrangement) ? arrangement : null, style, area)) {
      context.globalAlpha = opacity
      context.lineWidth = lineWidth ?? 1
      if (lineWidth === null) context.fill(new Path2D(d))
      else context.stroke(new Path2D(d))
    }
    context.restore()
  }
}

/** Draws the collage in full size. The screen uses the same data, so both look the same. */
export async function renderCollage(collage: Collage, sources: Sources): Promise<Blob> {
  const { width, height } = canvasSize(collage.shape)
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No canvas available')
  context.imageSmoothingQuality = 'high'
  await drawBackground(context, collage, sources)

  // One after another, because an opened photo needs much memory.
  const places = collagePlaces(collage)
  for (const slot of drawOrder(collage)) {
    const photo = collage.slots[slot]
    const place = places[slot]
    // An empty Polaroid is left out completely, like an empty place in a grid.
    if (!photo || !place) continue
    const rect = place.photo
    const jpeg = await sources.load(photo.id)
    // Better no picture than one with a hole in it.
    if (!jpeg) throw new Error('A photo is missing')
    const bitmap = await createImageBitmap(toBlob(jpeg))
    const visible = visibleRect(photo, rect)
    // Whole pixels, so that the edges between photo and line are sharp.
    const whole = place.outline ? (value: number) => value : Math.round
    const left = whole(rect.x)
    const top = whole(rect.y)
    const right = whole(rect.x + rect.width)
    const bottom = whole(rect.y + rect.height)
    const radius = cornerRadius(collage, rect)
    context.save()
    if (collage.arrangement.direction === 'free') {
      turnCanvas(context, place)
      drawPaper(context, place)
    }
    if (place.outline) context.clip(new Path2D(pathOf(place.outline)), 'evenodd')
    if (radius > 0) {
      context.beginPath()
      context.roundRect(left, top, right - left, bottom - top, radius)
      context.clip()
    }
    context.drawImage(
      bitmap,
      visible.x * bitmap.width,
      visible.y * bitmap.height,
      visible.width * bitmap.width,
      visible.height * bitmap.height,
      left,
      top,
      right - left,
      bottom - top,
    )
    context.restore()
    bitmap.close()
  }

  const stickers = stickerPlaces(collage)
  for (const [index, sticker] of collage.stickers.entries()) {
    const place = stickers[index]!
    const { x, y, width, height } = pictureArea(sticker, place)
    const image = await openSticker(sticker, sources)
    context.save()
    turnCanvas(context, place)
    context.drawImage(image, x, y, width, height)
    context.restore()
    if (image instanceof ImageBitmap) image.close()
  }
  return canvas.convertToBlob({ type: 'image/jpeg', quality: QUALITY })
}
