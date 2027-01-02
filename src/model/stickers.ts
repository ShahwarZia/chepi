import type { Size } from './canvas'
import type { Point } from './placement'
import { startSize, type TextContent, textSize } from './text'
import { centerOf, type Frame, type FrameGesture, type Limits, mayTouch, moveFrame, type Place, turnedSize } from './polaroids'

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

/** The middle, or a place a little beside the ones that were added before. */
function freePlace(stickers: Sticker[]): Point {
  let center = 0.5
  const isTaken = () =>
    stickers.some(({ centerX, centerY }) => Math.hypot(centerX - center, centerY - center) < 0.02)
  while (isTaken() && center < 0.8) center += 0.05
  return { x: center, y: center }
}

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

/** The free space between a sticker and its copy, as a fraction of the short side of the canvas */
const COPY_SPACE = 0.02

/**
 * The centre of a copy, in fractions of the canvas. It lies left or right of the sticker, where more space
 * is, or above or below if it only fits there. A place that another sticker already has is left out, so
 * that several copies in a row never cover each other.
 */
function placeBeside(stickers: Sticker[], sticker: Sticker, canvas: Size): Point {
  const { frame, angle } = stickerPlace(sticker, canvas)
  const center = centerOf(frame)
  const box = turnedSize(frame, angle)
  const space = COPY_SPACE * Math.min(canvas.width, canvas.height)
  const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)].map(Math.abs) as [number, number]
  // The shortest way on which the two turned frames do not cover each other
  const way = {
    x: Math.min(frame.width / cos, frame.height / sin) + space,
    y: Math.min(frame.width / sin, frame.height / cos) + space,
  }
  const right = { x: way.x, y: 0 }
  const left = { x: -way.x, y: 0 }
  const down = { x: 0, y: way.y }
  const up = { x: 0, y: -way.y }
  const sides = [
    ...(center.x <= canvas.width / 2 ? [right, left] : [left, right]),
    ...(center.y <= canvas.height / 2 ? [down, up] : [up, down]),
  ]
  const places = [1, 2, 3, 4, 5].flatMap((step) =>
    sides.map(({ x, y }) => ({ x: center.x + x * step, y: center.y + y * step })),
  )
  const isInside = ({ x, y }: Point, width: number, height: number) =>
    x >= width / 2 && x <= canvas.width - width / 2 && y >= height / 2 && y <= canvas.height - height / 2
  const taken = stickers.map((other) => ({ x: other.centerX * canvas.width, y: other.centerY * canvas.height }))
  const isFree = ({ x, y }: Point) =>
    taken.every((other) => Math.hypot(other.x - x, other.y - y) >= Math.min(way.x, way.y) / 2)
  // Large ones may not fit anywhere. Then only their centre stays on the canvas, like with the fingers.
  const clamped = places.map(({ x, y }) => ({
    x: Math.min(Math.max(x, 0), canvas.width),
    y: Math.min(Math.max(y, 0), canvas.height),
  }))
  const { x, y } =
    places.find((place) => isInside(place, box.width, box.height) && isFree(place)) ??
    places.find((place) => isInside(place, 0, 0) && isFree(place)) ??
    clamped.find(isFree) ??
    clamped[0]!
  return { x: x / canvas.width, y: y / canvas.height }
}

/** A second sticker or text beside the first one. It has the same size, angle and look and lies at the front. */
export function copySticker(stickers: Sticker[], id: string, copyId: string, canvas: Size): Sticker[] {
  const sticker = stickers.find((other) => other.id === id)
  if (!sticker) return stickers
  const { x, y } = placeBeside(stickers, sticker, canvas)
  return [...stickers, { ...sticker, id: copyId, centerX: x, centerY: y }]
}
