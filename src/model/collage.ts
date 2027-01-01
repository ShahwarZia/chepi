import { DEFAULT_SHAPE, type Shape, type Size, canvasSize, type Rect } from './canvas'
import { type Grid, type GridSpacing, slotCount, slotRects } from './grid'
import { type Line, moveLine, type Segment } from './lines'
import { type Gesture, type Photo, type PlacedPhoto, movePhoto, placeInMiddle } from './placement'

export const MAX_PHOTOS = 9

/** `corners` is the radius of the photos, like the spacing a fraction of the short side. */
export type CollageStyle = GridSpacing & { corners: number; color: string }

/** Everything that makes up a collage. It is never changed, every change makes a new one. */
export type Collage = {
  shape: Shape
  layoutId: string
  grid: Grid
  style: CollageStyle
  /** One entry for each place in the grid, in reading order. */
  slots: (PlacedPhoto | null)[]
  /** Photos that have no place in the current layout. */
  tray: PlacedPhoto[]
}

const START_STYLE: CollageStyle = { gap: 0.02, edge: 0.02, corners: 0, color: '#ffffff' }

export function createCollage(layoutId: string, grid: Grid, shape: Shape = DEFAULT_SHAPE): Collage {
  return {
    shape,
    layoutId,
    grid,
    style: START_STYLE,
    slots: Array<null>(slotCount(grid)).fill(null),
    tray: [],
  }
}

/** Collages that were saved by an older version do not have every part of the style yet. */
export function completeCollage(collage: Collage): Collage {
  return { ...collage, style: { ...START_STYLE, ...collage.style } }
}

export function photosOf(collage: Collage): PlacedPhoto[] {
  return collage.slots.filter((slot) => slot !== null)
}

export function collageRects(collage: Collage, size: Size = canvasSize(collage.shape)): Rect[] {
  return slotRects(collage.grid, collage.style, size)
}

/** The radius for a slot. A small slot can at most become fully round. */
export function cornerRadius(collage: Collage, slot: Size, canvas: Size = canvasSize(collage.shape)): number {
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
  const canvas = canvasSize(collage.shape)
  const { grid, guide } = moveLine(collage.grid, collage.style, canvas, line, position, snapDistance)
  return { collage: grid === collage.grid ? collage : { ...collage, grid }, guide }
}

export function setShape(collage: Collage, shape: Shape): Collage {
  return shape === collage.shape ? collage : { ...collage, shape }
}

/** Moves the photos along in order. Photos without a place wait in the tray and come back later. */
export function setLayout(collage: Collage, layoutId: string, grid: Grid): Collage {
  if (layoutId === collage.layoutId) return collage
  const photos = [...photosOf(collage), ...collage.tray]
  const count = slotCount(grid)
  return {
    ...collage,
    layoutId,
    grid,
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
  const rect = collageRects(collage)[slot]
  if (!photo || !rect) return collage
  const moved = movePhoto(photo, rect, gesture)
  return moved === photo ? collage : withSlot(collage, slot, moved)
}
