import { canvasSize } from '../model/canvas'
import { type Collage, collagePlaces, cornerRadius, drawOrder } from '../model/collage'
import { visibleRect } from '../model/placement'
import { centerOf, type Place, POLAROID, turn } from '../model/polaroids'

const QUALITY = 0.92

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

/** Draws the collage in full size. The screen uses the same data, so both look the same. */
export async function renderCollage(
  collage: Collage,
  loadPhoto: (photoId: string) => Promise<ArrayBuffer | undefined>,
): Promise<Blob> {
  const { width, height } = canvasSize(collage.shape)
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No canvas available')
  context.imageSmoothingQuality = 'high'
  context.fillStyle = collage.style.color
  context.fillRect(0, 0, width, height)

  // One after another, because an opened photo needs much memory.
  const places = collagePlaces(collage)
  for (const slot of drawOrder(collage)) {
    const photo = collage.slots[slot]
    const place = places[slot]
    // An empty Polaroid is left out completely, like an empty place in a grid.
    if (!photo || !place) continue
    const rect = place.photo
    const jpeg = await loadPhoto(photo.id)
    // Better no picture than one with a hole in it.
    if (!jpeg) throw new Error('A photo is missing')
    const bitmap = await createImageBitmap(new Blob([jpeg], { type: 'image/jpeg' }))
    const visible = visibleRect(photo, rect)
    // Whole pixels, so that the edges between photo and line are sharp.
    const left = Math.round(rect.x)
    const top = Math.round(rect.y)
    const right = Math.round(rect.x + rect.width)
    const bottom = Math.round(rect.y + rect.height)
    const radius = cornerRadius(collage, rect)
    context.save()
    if (collage.arrangement.direction === 'free') {
      const center = centerOf(place.frame)
      context.translate(center.x, center.y)
      context.rotate((place.angle * Math.PI) / 180)
      context.translate(-center.x, -center.y)
      drawPaper(context, place)
    }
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
  return canvas.convertToBlob({ type: 'image/jpeg', quality: QUALITY })
}
