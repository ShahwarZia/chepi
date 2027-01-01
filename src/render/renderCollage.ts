import { canvasSize } from '../model/canvas'
import { type Collage, collageRects, cornerRadius } from '../model/collage'
import { visibleRect } from '../model/placement'

const QUALITY = 0.92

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
  for (const [index, rect] of collageRects(collage).entries()) {
    const photo = collage.slots[index]
    if (!photo) continue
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
