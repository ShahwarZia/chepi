import type { Size } from './canvas'
import { type Frame, type FrameGesture, type Limits, mayTouch, moveFrame, type Place } from './polaroids'

/** From the library, or a cut-out of the user that is stored like a photo. */
export type StickerPicture =
  | { kind: 'library'; name: string }
  | { kind: 'own'; id: string; width: number; height: number }

/** A cut-out that the user has imported. It can be used again in every collage. */
export type ImportedSticker = { id: string; width: number; height: number; importedAt: number }

export const MAX_IMPORTED = 20

/** The ones that are kept, the newest first. */
export function latestImported(stickers: ImportedSticker[]): ImportedSticker[] {
  return [...stickers].sort((a, b) => b.importedAt - a.importedAt).slice(0, MAX_IMPORTED)
}

/** `size` is the long side of the picture, as a fraction of the short side of the canvas. */
export type Sticker = Frame & { id: string; picture: StickerPicture }

/** Still large enough to be seen and touched, and large enough to fill the canvas. */
export const STICKER_LIMITS: Limits = { min: 0.08, max: 2 }
/** As large as the balloon in docs/design.png */
const LIBRARY_SIZE = 0.22
const OWN_SIZE = 0.5

export function stickerPlace({ picture, centerX, centerY, size, angle }: Sticker, canvas: Size): Place {
  const longSide = size * Math.min(canvas.width, canvas.height)
  const ratio = picture.kind === 'own' ? picture.width / picture.height : 1
  const width = ratio > 1 ? longSide : longSide * ratio
  const height = ratio > 1 ? longSide / ratio : longSide
  const frame = { x: centerX * canvas.width - width / 2, y: centerY * canvas.height - height / 2, width, height }
  return { frame, photo: frame, angle }
}

/** A new sticker lies in the middle, or a little beside the ones that were added before. */
export function addSticker(stickers: Sticker[], id: string, picture: StickerPicture): Sticker[] {
  let center = 0.5
  const isTaken = () =>
    stickers.some(({ centerX, centerY }) => Math.hypot(centerX - center, centerY - center) < 0.02)
  while (isTaken() && center < 0.8) center += 0.05
  const size = picture.kind === 'own' ? OWN_SIZE : LIBRARY_SIZE
  return [...stickers, { id, picture, centerX: center, centerY: center, size, angle: 0 }]
}

/** Nothing changes if no other sticker lies above it: a tap would then be an invisible undo step. */
export function stickerToFront(stickers: Sticker[], id: string, canvas: Size): Sticker[] {
  const index = stickers.findIndex((sticker) => sticker.id === id)
  const sticker = stickers[index]
  if (!sticker) return stickers
  const place = stickerPlace(sticker, canvas)
  const isCovered = stickers.slice(index + 1).some((above) => mayTouch(place, stickerPlace(above, canvas)))
  return isCovered ? [...stickers.filter((other) => other !== sticker), sticker] : stickers
}

/** Moves, resizes and turns a sticker, which also brings it to the front. */
export function moveSticker(stickers: Sticker[], id: string, canvas: Size, gesture: FrameGesture): Sticker[] {
  const front = stickerToFront(stickers, id, canvas)
  const sticker = front.find((other) => other.id === id)
  if (!sticker) return stickers
  const moved = moveFrame(sticker, canvas, gesture, STICKER_LIMITS)
  return moved === sticker ? front : front.map((other) => (other === sticker ? moved : other))
}
