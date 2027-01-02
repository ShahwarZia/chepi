import { DEFAULT_SHAPE, type Shape, type Size, canvasSize } from './canvas'
import { type Grid, type GridSpacing, slotCount, slotRects } from './grid'
import { type Line, moveLine, type Segment } from './lines'
import { type Gesture, type Photo, type PlacedPhoto, type Point, movePhoto, placeInMiddle } from './placement'
import type { Pattern } from './patterns'
import { type Handle, moveHandle, type Playful, playfulCount, playfulPlaces, type Spacing } from './playful'
import {
  bringToFront,
  centerOf,
  contains,
  type FrameGesture,
  framePlace,
  moveFrame,
  type Place,
  POLAROID_LIMITS,
  type Polaroids,
  turn,
} from './polaroids'
import { addSticker, copySticker, isText, moveSticker, putText, type Sticker, type StickerPicture, type TextSticker, stickerPlace, stickerToFront } from './stickers'

export const MAX_PHOTOS = 9

/** `corners` is the radius of the photos, like the spacing a fraction of the short side. */
export type CollageStyle = GridSpacing & {
  corners: number
  color: string
  /** Lies on the colour, in a second colour that follows from it. */
  pattern: Pattern | null
  /** Fills the background instead of the colour. It is not one of the 9 photos. */
  photo: Photo | null
}

/** Where the photos are: in a grid, in one of the playful layouts, or as Polaroids that lie anywhere. */
export type Arrangement = Grid | Playful | Polaroids

export function isGrid(arrangement: Arrangement): arrangement is Grid {
  return arrangement.direction === 'rows' || arrangement.direction === 'columns'
}

export function isPlayful(arrangement: Arrangement): arrangement is Playful {
  return !isGrid(arrangement) && arrangement.direction !== 'free'
}

/** Everything that makes up a collage. It is never changed, every change makes a new one. */
export type Collage = {
  shape: Shape
  layoutId: string
  arrangement: Arrangement
  style: CollageStyle
  /** One entry for each place in the layout, in reading order. */
  slots: (PlacedPhoto | null)[]
  /** Photos that have no place in the current layout. */
  tray: PlacedPhoto[]
  /** From the back to the front, always above the photos. */
  /** Stickers and texts, from the back to the front */
  stickers: Sticker[]
}

const START_STYLE: CollageStyle = { gap: 0.02, edge: 0.02, corners: 0, color: '#ffffff', pattern: null, photo: null }

function placeCount(arrangement: Arrangement): number {
  if (arrangement.direction === 'free') return arrangement.frames.length
  return isGrid(arrangement) ? slotCount(arrangement) : playfulCount(arrangement)
}

export function createCollage(layoutId: string, arrangement: Arrangement, shape: Shape = DEFAULT_SHAPE): Collage {
  return {
    shape,
    layoutId,
    arrangement,
    style: START_STYLE,
    slots: Array<null>(placeCount(arrangement)).fill(null),
    tray: [],
    stickers: [],
  }
}

/** A collage as an older version has saved it: with `grid`, or without the newer parts. */
export type OldCollage = Omit<Collage, 'arrangement' | 'style' | 'stickers'> & {
  arrangement?: Arrangement
  grid?: Grid
  style: Partial<CollageStyle>
  stickers?: Sticker[]
}

/** Until phase 10, a copy of every photo was saved inside the collage by mistake. This leaves it out. */
export function withoutCopies<T extends Pick<Collage, 'slots' | 'tray'>>(collage: T): T {
  const clean = ({ id, width, height, centerX, centerY, zoom }: PlacedPhoto): PlacedPhoto => ({
    id,
    width,
    height,
    centerX,
    centerY,
    zoom,
  })
  return { ...collage, slots: collage.slots.map((photo) => photo && clean(photo)), tray: collage.tray.map(clean) }
}

export function completeCollage({ grid, arrangement = grid, style, stickers = [], ...rest }: OldCollage): Collage {
  if (!arrangement) throw new Error('A collage has no layout')
  return { ...rest, arrangement, style: { ...START_STYLE, ...style }, stickers }
}

export function photosOf(collage: Collage): PlacedPhoto[] {
  return collage.slots.filter((slot) => slot !== null)
}

/** Nothing to keep or to save before there is something in the collage. */
export function isEmpty(collage: Collage): boolean {
  return collage.stickers.length === 0 && !collage.style.photo && collage.slots.every((photo) => photo === null)
}

/** All pictures of the user that belong to a collage. Everything else can be deleted. */
export function pictureIds({
  slots,
  tray,
  style,
  stickers = [],
}: Pick<OldCollage, 'slots' | 'tray' | 'style' | 'stickers'>): string[] {
  const photos = [...slots, ...tray, style.photo].flatMap((photo) => (photo ? [photo.id] : []))
  return [...photos, ...stickers.flatMap(({ picture }) => (picture.kind === 'own' ? [picture.id] : []))]
}

/** The place of every photo. In a grid, frame and photo are the same and nothing is turned. */
export function arrange(arrangement: Arrangement, spacing: Spacing, size: Size): Place[] {
  if (arrangement.direction === 'free') return arrangement.frames.map((frame) => framePlace(frame, size))
  if (!isGrid(arrangement)) return playfulPlaces(arrangement, spacing, size)
  return slotRects(arrangement, spacing, size).map((rect) => ({ frame: rect, photo: rect, angle: 0 }))
}

export function collagePlaces(collage: Collage): Place[] {
  return arrange(collage.arrangement, collage.style, canvasSize(collage.shape))
}

/** The slots from the back to the front, as they have to be drawn. */
export function drawOrder({ arrangement, slots }: Pick<Collage, 'arrangement' | 'slots'>): number[] {
  if (arrangement.direction === 'free') return arrangement.order
  const all = slots.map((_, index) => index)
  // The first photo is the one in the shape on top.
  return arrangement.direction === 'centre' ? [...all.slice(1), 0] : all
}

/** The topmost slot at a point, or null. */
export function slotAt(collage: Collage, point: Point): number | null {
  const places = collagePlaces(collage)
  return [...drawOrder(collage)].reverse().find((slot) => contains(places[slot]!, point)) ?? null
}

/** The radius for a slot of a grid. A small slot can at most become fully round. Outlines are already round. */
export function cornerRadius(collage: Collage, slot: Size): number {
  if (!isGrid(collage.arrangement)) return 0
  const canvas = canvasSize(collage.shape)
  const wanted = collage.style.corners * Math.min(canvas.width, canvas.height)
  return Math.min(wanted, slot.width / 2, slot.height / 2)
}

/** There is either a photo or a colour behind everything. Choosing one of them replaces the other. */
export function setStyle(collage: Collage, change: Partial<CollageStyle>): Collage {
  const style = { ...collage.style, ...change }
  if (change.photo) style.pattern = null
  else if (change.color !== undefined || change.pattern !== undefined) style.photo = null
  const same = (Object.keys(style) as (keyof CollageStyle)[]).every((key) => style[key] === collage.style[key])
  return same ? collage : { ...collage, style }
}

/** `position` and `snapDistance` are in the units of `canvasSize`. */
export function moveCollageLine(
  collage: Collage,
  line: Line,
  position: number,
  snapDistance: number,
): { collage: Collage; guide: Segment | null } {
  const { arrangement } = collage
  if (!isGrid(arrangement)) return { collage, guide: null }
  const canvas = canvasSize(collage.shape)
  const { grid, guide } = moveLine(arrangement, collage.style, canvas, line, position, snapDistance)
  return { collage: grid === arrangement ? collage : { ...collage, arrangement: grid }, guide }
}

/** Moves a round handle. `to` and `inset` are in the units of `canvasSize`. */
export function moveCollageHandle(collage: Collage, handle: Handle, to: Point, inset: number): Collage {
  const { arrangement, style, shape } = collage
  if (!isPlayful(arrangement)) return collage
  const moved = moveHandle(arrangement, style, canvasSize(shape), handle, to, inset)
  return moved === arrangement ? collage : { ...collage, arrangement: moved }
}

export function setShape(collage: Collage, shape: Shape): Collage {
  return shape === collage.shape ? collage : { ...collage, shape }
}

/** Moves the photos along in order. Photos without a place wait in the tray and come back later. */
export function setLayout(collage: Collage, layoutId: string, arrangement: Arrangement): Collage {
  if (layoutId === collage.layoutId) return collage
  const photos = [...photosOf(collage), ...collage.tray]
  const count = placeCount(arrangement)
  return {
    ...collage,
    layoutId,
    arrangement,
    slots: Array.from({ length: count }, (_, index) => photos[index] ?? null),
    tray: photos.slice(count),
  }
}

function withSlot(collage: Collage, slot: number, photo: PlacedPhoto | null): Collage {
  return { ...collage, slots: collage.slots.map((old, index) => (index === slot ? photo : old)) }
}

/** Puts a new photo into `slot`. If that is taken, it uses the first empty slot or the tray. */
export function addPhoto(collage: Collage, photo: Photo, slot: number): Collage {
  const placed = placeInMiddle(photo)
  const target = collage.slots[slot] === null ? slot : collage.slots.indexOf(null)
  return target === -1 ? { ...collage, tray: [...collage.tray, placed] } : withSlot(collage, target, placed)
}

/** The empty slots for several new photos: the one that was tapped, then the others in reading order. */
export function slotsToFill(collage: Collage, tapped: number): number[] {
  const empty = collage.slots.flatMap((photo, slot) => (photo ? [] : [slot]))
  return [tapped, ...empty.filter((slot) => slot !== tapped)]
}

/** Puts a new photo in the place of `oldId`, also if that one has moved to another slot. */
export function replacePhoto(collage: Collage, oldId: string, photo: Photo): Collage {
  const slot = collage.slots.findIndex((old) => old?.id === oldId)
  return slot === -1 ? addPhoto(collage, photo, slot) : withSlot(collage, slot, placeInMiddle(photo))
}

export function removePhoto(collage: Collage, slot: number): Collage {
  return collage.slots[slot] ? withSlot(collage, slot, null) : collage
}

export function swapPhotos(collage: Collage, a: number, b: number): Collage {
  const first = collage.slots[a]
  const second = collage.slots[b]
  if (a === b || first === undefined || second === undefined) return collage
  return withSlot(withSlot(collage, a, second), b, first)
}

/** Puts a waiting photo into `slot`. A photo that is already there waits in its place. */
export function placeWaitingPhoto(collage: Collage, photoId: string, slot: number): Collage {
  const waiting = collage.tray.find(({ id }) => id === photoId)
  const old = collage.slots[slot]
  if (!waiting || old === undefined) return collage
  const tray = collage.tray.flatMap((photo) => (photo !== waiting ? [photo] : old ? [old] : []))
  return { ...withSlot(collage, slot, waiting), tray }
}

/** Positions in `gesture` are in the units of `canvasSize`. */
export function movePhotoInSlot(collage: Collage, slot: number, gesture: Gesture): Collage {
  const photo = collage.slots[slot]
  const place = collagePlaces(collage)[slot]
  if (!photo || !place) return collage
  // In a turned frame, the photo moves along the sides of the frame. So the fingers are turned back.
  const center = centerOf(place.frame)
  const from = turn(gesture.from, center, -place.angle)
  const to = turn(gesture.to, center, -place.angle)
  const moved = movePhoto(photo, place.photo, { ...gesture, from, to })
  return moved === photo ? collage : withSlot(collage, slot, moved)
}

export function bringSlotToFront(collage: Collage, slot: number): Collage {
  const { arrangement, shape } = collage
  if (arrangement.direction !== 'free') return collage
  const changed = bringToFront(arrangement, slot, canvasSize(shape))
  return changed === arrangement ? collage : { ...collage, arrangement: changed }
}

/** Moves, resizes and turns a Polaroid, which also brings it to the front. */
export function movePolaroid(collage: Collage, slot: number, gesture: FrameGesture): Collage {
  const front = bringSlotToFront(collage, slot)
  const { arrangement, shape } = front
  const frame = arrangement.direction === 'free' ? arrangement.frames[slot] : undefined
  if (arrangement.direction !== 'free' || !frame) return collage
  const moved = moveFrame(frame, canvasSize(shape), gesture, POLAROID_LIMITS)
  if (moved === frame) return front
  const frames = arrangement.frames.map((old, index) => (index === slot ? moved : old))
  return { ...front, arrangement: { ...arrangement, frames } }
}

function withStickers(collage: Collage, stickers: Sticker[]): Collage {
  return stickers === collage.stickers ? collage : { ...collage, stickers }
}

export function stickerPlaces(collage: Collage): Place[] {
  const canvas = canvasSize(collage.shape)
  return collage.stickers.map((sticker) => stickerPlace(sticker, canvas))
}

/** The topmost text or the topmost sticker at a point. A small one can be touched up to `reach` from its centre. */
export function stickerAt(collage: Collage, point: Point, reach: number, kind: 'text' | 'sticker'): string | null {
  const places = stickerPlaces(collage)
  const index = places.findLastIndex(({ frame, photo, angle }, place) => {
    if (isText(collage.stickers[place]!) !== (kind === 'text')) return false
    const center = centerOf(frame)
    const width = Math.max(frame.width, reach * 2)
    const height = Math.max(frame.height, reach * 2)
    const touched = { x: center.x - width / 2, y: center.y - height / 2, width, height }
    return contains({ frame: touched, photo, angle }, point)
  })
  return collage.stickers[index]?.id ?? null
}

export function addStickerTo(collage: Collage, id: string, picture: StickerPicture, at?: Point): Collage {
  return withStickers(collage, addSticker(collage.stickers, id, picture, at))
}

export function putTextOn(collage: Collage, text: TextSticker): Collage {
  return withStickers(collage, putText(collage.stickers, text))
}

export function bringStickerToFront(collage: Collage, id: string): Collage {
  return withStickers(collage, stickerToFront(collage.stickers, id, canvasSize(collage.shape)))
}

export function moveStickerIn(collage: Collage, id: string, gesture: FrameGesture): Collage {
  return withStickers(collage, moveSticker(collage.stickers, id, canvasSize(collage.shape), gesture))
}

export function copyStickerIn(collage: Collage, id: string, copyId: string): Collage {
  return withStickers(collage, copySticker(collage.stickers, id, copyId))
}

export function removeSticker(collage: Collage, id: string): Collage {
  const stickers = collage.stickers.filter((sticker) => sticker.id !== id)
  return stickers.length === collage.stickers.length ? collage : { ...collage, stickers }
}
