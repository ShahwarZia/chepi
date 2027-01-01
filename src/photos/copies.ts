/** Copies of one photo as JPEGs, or of one cut-out as PNGs. Only `full` is used for the saved picture. */
export type PhotoCopies = {
  width: number
  height: number
  full: ArrayBuffer
  screen: ArrayBuffer
  small: ArrayBuffer
}

const QUALITY = 0.9
const FULL_SIDE = 3000
/** PNGs are large, and a cut-out rarely fills the whole collage. */
const CUT_OUT_SIDE = 2000
/** Nine photos of 3000 px would need too much memory on screen. */
const SCREEN_SIDE = 1600
const SMALL_SIDE = 480

export type Kind = 'photo' | 'cut-out'

export class NoTransparencyError extends Error {}

function drawCopy(
  source: CanvasImageSource,
  width: number,
  height: number,
  longSide: number,
  kind: Kind,
): OffscreenCanvas {
  const scale = Math.min(1, longSide / Math.max(width, height))
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(width * scale)),
    Math.max(1, Math.round(height * scale)),
  )
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No canvas available')
  // JPEG has no transparency. Without this, transparent parts would turn black.
  if (kind === 'photo') {
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
  }
  context.imageSmoothingQuality = 'high'
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}

function hasTransparency(canvas: OffscreenCanvas): boolean {
  const pixels = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data ?? []
  for (let alpha = 3; alpha < pixels.length; alpha += 4) if (pixels[alpha]! < 128) return true
  return false
}

export async function makeCopies(
  source: CanvasImageSource,
  width: number,
  height: number,
  kind: Kind,
): Promise<PhotoCopies> {
  const full = drawCopy(source, width, height, kind === 'photo' ? FULL_SIDE : CUT_OUT_SIDE, kind)
  // The opened photo needs about 100 MB. Free it before the next step needs memory.
  if (source instanceof ImageBitmap) source.close()
  const screen = drawCopy(full, full.width, full.height, SCREEN_SIDE, kind)
  const small = drawCopy(screen, screen.width, screen.height, SMALL_SIDE, kind)
  if (kind === 'cut-out' && !hasTransparency(small)) throw new NoTransparencyError()
  const type = kind === 'photo' ? 'image/jpeg' : 'image/png'
  const pack = async (canvas: OffscreenCanvas) =>
    (await canvas.convertToBlob({ type, quality: QUALITY })).arrayBuffer()
  return {
    width: full.width,
    height: full.height,
    full: await pack(full),
    screen: await pack(screen),
    small: await pack(small),
  }
}
