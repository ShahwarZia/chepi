import type { Size } from './canvas'
import type { Point } from './placement'
import { startSize, type TextContent, textSize } from './text'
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

/**
 * A sticker or a text. `size` is the long side of the picture or the font size of the text, as a fraction
 * of the short side of the canvas.
 */
export type Sticker = Frame & { id: string; picture: StickerPicture | TextContent }
export type TextSticker = Sticker & { picture: TextContent }

export function isText(sticker: Sticker): sticker is TextSticker {
  return sticker.picture.kind === 'text'
}

/** Still large enough to be seen and touched, and large enough to fill the canvas. */
export const STICKER_LIMITS: Limits = { min: 0.08, max: 2 }
/** A long text needs small letters to fit on the canvas. */
export const TEXT_LIMITS: Limits = { min: 0.01, max: 1 }
/** As large as the balloon in docs/design.png */
const LIBRARY_SIZE = 0.22
const OWN_SIZE = 0.5

export function stickerPlace({ picture, centerX, centerY, size, angle }: Sticker, canvas: Size): Place {
  if (picture.kind === 'text') {
    const { width, height } = textSize(picture, size, canvas)
    const frame = { x: centerX * canvas.width - width / 2, y: centerY * canvas.height - height / 2, width, height }
    return { frame, photo: frame, angle }
  }
  const longSide = size * Math.min(canvas.width, canvas.height)
  const ratio = picture.kind === 'own' ? picture.width / picture.height : 1
  const width = ratio > 1 ? longSide : longSide * ratio
  const height = ratio > 1 ? longSide / ratio : longSide
  const frame = { x: centerX * canvas.width - width / 2, y: centerY * canvas.height - height / 2, width, height }
  return { frame, photo: frame, angle }
}

/** From one sticker to the next one that is added or copied, in fractions of the canvas */
const STEP = 0.05

function isTaken(stickers: Sticker[], { x, y }: Point): boolean {
  return stickers.some(({ centerX, centerY }) => Math.hypot(centerX - x, centerY - y) < 0.02)
}

/** The middle, or a place a little beside the ones that were added before. */
function freePlace(stickers: Sticker[]): Point {
  let center = 0.5
  while (isTaken(stickers, { x: center, y: center }) && center < 0.8) center += STEP
  return { x: center, y: center }
}

/** The next free place to the bottom right. If the canvas ends there, the next one to the top left. */
function placeBeside(stickers: Sticker[], { x, y }: Point): Point {
  for (const step of [STEP, -STEP]) {
    for (let at = { x: x + step, y: y + step }; isOnCanvas(at); at = { x: at.x + step, y: at.y + step }) {
      if (!isTaken(stickers, at)) return at
    }
  }
  // In the two other corners there is no room in either direction.
  return { x: x + (x < 0.5 ? STEP : -STEP), y: y + (y < 0.5 ? STEP : -STEP) }
}

const isOnCanvas = ({ x, y }: Point) => Math.min(x, y) >= 0 && Math.max(x, y) <= 1

/** A new text, as large as it can be. It only belongs to the collage after `putText`. */
export function createText(stickers: Sticker[], id: string, picture: TextContent, canvas: Size): TextSticker {
  const { x, y } = freePlace(stickers)
  return { id, picture, centerX: x, centerY: y, size: startSize(picture, canvas), angle: 0 }
}

/** Adds or changes a text. An empty one is removed, so a collage never has any. */
export function putText(stickers: Sticker[], text: TextSticker): Sticker[] {
  const old = stickers.find(({ id }) => id === text.id)
  if (text.picture.text === '') return old ? stickers.filter((other) => other !== old) : stickers
  if (!old) return [...stickers, text]
  const same = JSON.stringify([old.picture, old.size]) === JSON.stringify([text.picture, text.size])
  return same ? stickers : stickers.map((other) => (other === old ? text : other))
}

/**
 * A new sticker lies at `at`, in fractions of the canvas. Without that it lies in the middle, or a little
 * beside the ones that were added before.
 */
export function addSticker(stickers: Sticker[], id: string, picture: StickerPicture, at?: Point): Sticker[] {
  const size = picture.kind === 'own' ? OWN_SIZE : LIBRARY_SIZE
  const { x, y } = at ?? freePlace(stickers)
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
  const moved = moveFrame(sticker, canvas, gesture, isText(sticker) ? TEXT_LIMITS : STICKER_LIMITS)
  return moved === sticker ? front : front.map((other) => (other === sticker ? moved : other))
}

/** A second sticker or text, a little beside the first one. It has the same size, angle and look and lies at the front. */
export function copySticker(stickers: Sticker[], id: string, copyId: string): Sticker[] {
  const sticker = stickers.find((other) => other.id === id)
  if (!sticker) return stickers
  const { x, y } = placeBeside(stickers, { x: sticker.centerX, y: sticker.centerY })
  return [...stickers, { ...sticker, id: copyId, centerX: x, centerY: y }]
}
