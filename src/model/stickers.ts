import type { Size } from './canvas'
import type { Point } from './placement'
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

/** A sticker that was used in any collage. Each picture is only once in the list. */
export type RecentSticker = { key: string; picture: StickerPicture; usedAt: number }

export const MAX_RECENT = 20

export function recentSticker(picture: StickerPicture, usedAt: number): RecentSticker {
  return { key: picture.kind === 'own' ? `own:${picture.id}` : `library:${picture.name}`, picture, usedAt }
}

/** The ones that are kept, the last used first. */
export function latestUsed(stickers: RecentSticker[]): RecentSticker[] {
  return [...stickers].sort((a, b) => b.usedAt - a.usedAt).slice(0, MAX_RECENT)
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

/**
 * A new sticker lies at `at`, in fractions of the canvas. Without that it lies in the middle, or a little
 * beside the ones that were added before.
 */
export function addSticker(stickers: Sticker[], id: string, picture: StickerPicture, at?: Point): Sticker[] {
  let center = 0.5
  const isTaken = () =>
    stickers.some(({ centerX, centerY }) => Math.hypot(centerX - center, centerY - center) < 0.02)
  while (isTaken() && center < 0.8) center += 0.05
  const size = picture.kind === 'own' ? OWN_SIZE : LIBRARY_SIZE
  const { x, y } = at ?? { x: center, y: center }
  return [...stickers, { id, picture, centerX: x, centerY: y, size, angle: 0 }]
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
