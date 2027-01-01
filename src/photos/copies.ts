/** JPEG copies of one photo. Only `full` is used for the saved picture. */
export type PhotoCopies = {
  width: number
  height: number
  full: ArrayBuffer
  screen: ArrayBuffer
  small: ArrayBuffer
}

const QUALITY = 0.9
const FULL_SIDE = 3000
/** Nine photos of 3000 px would need too much memory on screen. */
const SCREEN_SIDE = 1600
const SMALL_SIDE = 480

function drawCopy(source: CanvasImageSource, width: number, height: number, longSide: number): OffscreenCanvas {
  const scale = Math.min(1, longSide / Math.max(width, height))
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(width * scale)),
    Math.max(1, Math.round(height * scale)),
  )
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No canvas available')
  // JPEG has no transparency. Without this, transparent parts would turn black.
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.imageSmoothingQuality = 'high'
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}

async function toJpeg(canvas: OffscreenCanvas): Promise<ArrayBuffer> {
  return (await canvas.convertToBlob({ type: 'image/jpeg', quality: QUALITY })).arrayBuffer()
}

export async function makeCopies(source: CanvasImageSource, width: number, height: number): Promise<PhotoCopies> {
  const full = drawCopy(source, width, height, FULL_SIDE)
  // The opened photo needs about 100 MB. Free it before the next step needs memory.
  if (source instanceof ImageBitmap) source.close()
  const screen = drawCopy(full, full.width, full.height, SCREEN_SIDE)
  const small = drawCopy(screen, screen.width, screen.height, SMALL_SIDE)
  return {
    width: full.width,
    height: full.height,
    full: await toJpeg(full),
    screen: await toJpeg(screen),
    small: await toJpeg(small),
  }
}
