import { DEFAULT_SHAPE, type Shape, type Size, canvasSize } from './canvas'
import { type Grid, type GridSpacing, slotCount, slotRects } from './grid'
import { type Line, moveLine, type Segment } from './lines'
import { type Gesture, type Photo, type PlacedPhoto, type Point, movePhoto, placeInMiddle } from './placement'
import {
  bringToFront,
  centerOf,
  contains,
  type FrameGesture,
  framePlace,
  moveFrame,
  type Place,
  type Polaroids,
  turn,
} from './polaroids'

export const MAX_PHOTOS = 9

/** `corners` is the radius of the photos, like the spacing a fraction of the short side. */
export type CollageStyle = GridSpacing & { corners: number; color: string }

/** Where the photos are: in a grid without gaps, or as Polaroids that lie anywhere. */
export type Arrangement = Grid | Polaroids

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
}

const START_STYLE: CollageStyle = { gap: 0.02, edge: 0.02, corners: 0, color: '#ffffff' }

function placeCount(arrangement: Arrangement): number {
  return arrangement.direction === 'free' ? arrangement.frames.length : slotCount(arrangement)
}

export function createCollage(layoutId: string, arrangement: Arrangement, shape: Shape = DEFAULT_SHAPE): Collage {
  return {
    shape,
    layoutId,
    arrangement,
    style: START_STYLE,
    slots: Array<null>(placeCount(arrangement)).fill(null),
    tray: [],
  }
}

/** A collage as an older version has saved it: with `grid`, or without every part of the style. */
export type OldCollage = Omit<Collage, 'arrangement' | 'style'> & {
  arrangement?: Arrangement
  grid?: Grid
  style: Partial<CollageStyle>
}

export function completeCollage({ grid, arrangement = grid, style, ...rest }: OldCollage): Collage {
  if (!arrangement) throw new Error('A collage has no layout')
  return { ...rest, arrangement, style: { ...START_STYLE, ...style } }
}

export function photosOf(collage: Collage): PlacedPhoto[] {
  return collage.slots.filter((slot) => slot !== null)
}

/** The place of every photo. In a grid, frame and photo are the same and nothing is turned. */
export function arrange(arrangement: Arrangement, spacing: GridSpacing, size: Size): Place[] {
  return arrangement.direction === 'free'
    ? arrangement.frames.map((frame) => framePlace(frame, size))
    : slotRects(arrangement, spacing, size).map((rect) => ({ frame: rect, photo: rect, angle: 0 }))
}

export function collagePlaces(collage: Collage): Place[] {
  return arrange(collage.arrangement, collage.style, canvasSize(collage.shape))
}

/** The slots from the back to the front, as they have to be drawn. */
export function drawOrder({ arrangement, slots }: Pick<Collage, 'arrangement' | 'slots'>): number[] {
  return arrangement.direction === 'free' ? arrangement.order : slots.map((_, index) => index)
}

/** The topmost slot at a point, or null. */
export function slotAt(collage: Collage, point: Point): number | null {
  const places = collagePlaces(collage)
  return [...drawOrder(collage)].reverse().find((slot) => contains(places[slot]!, point)) ?? null
}

/** The radius for a slot. A small slot can at most become fully round. Polaroids stay square. */
export function cornerRadius(collage: Collage, slot: Size): number {
  if (collage.arrangement.direction === 'free') return 0
  const canvas = canvasSize(collage.shape)
  const wanted = collage.style.corners * Math.min(canvas.width, canvas.height)
  return Math.min(wanted, slot.width / 2, slot.height / 2)
}

export function setStyle(collage: Collage, change: Partial<CollageStyle>): Collage {
  const style = { ...collage.style, ...change }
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
  if (arrangement.direction === 'free') return { collage, guide: null }
  const canvas = canvasSize(collage.shape)
  const { grid, guide } = moveLine(arrangement, collage.style, canvas, line, position, snapDistance)
  return { collage: grid === arrangement ? collage : { ...collage, arrangement: grid }, guide }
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
  const moved = moveFrame(frame, canvasSize(shape), gesture)
  if (moved === frame) return front
  const frames = arrangement.frames.map((old, index) => (index === slot ? moved : old))
  return { ...front, arrangement: { ...arrangement, frames } }
}
