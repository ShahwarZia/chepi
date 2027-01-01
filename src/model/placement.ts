import type { Rect, Size } from './canvas'

export const MIN_ZOOM = 1
export const MAX_ZOOM = 4

export type Photo = { id: string; width: number; height: number }

/**
 * A photo and the part of it the user wants to see. The centre is a point of the photo, as
 * fractions of its size. It is the wish of the user: near the border of a photo the visible part
 * may have to move away from it, so that the slot stays full. The wish is kept, so the photo
 * returns to it when the slot changes again.
 */
export type PlacedPhoto = Photo & { centerX: number; centerY: number; zoom: number }

export type Point = { x: number; y: number }

/** What the fingers did: the point between them moved, and their distance changed by `scale`. */
export type Gesture = { from: Point; to: Point; scale: number }

export function placeInMiddle(photo: Photo): PlacedPhoto {
  return { ...photo, centerX: 0.5, centerY: 0.5, zoom: MIN_ZOOM }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

/** Keeps a visible part of length `visible` inside the photo, which reaches from 0 to 1. */
function clampCenter(center: number, visible: number): number {
  return clamp(center, visible / 2, 1 - visible / 2)
}

/** The size of the visible part, as fractions of the photo. Never more than the photo has. */
function visiblePart(photo: Photo, zoom: number, slot: Size): Size {
  const scale = Math.max(slot.width / photo.width, slot.height / photo.height) * zoom
  return {
    width: Math.min(1, slot.width / (photo.width * scale)),
    height: Math.min(1, slot.height / (photo.height * scale)),
  }
}

/** The part of the photo that fills the slot, as fractions of the photo. */
export function visibleRect(photo: PlacedPhoto, slot: Size): Rect {
  const { width, height } = visiblePart(photo, photo.zoom, slot)
  return {
    x: clampCenter(photo.centerX, width) - width / 2,
    y: clampCenter(photo.centerY, height) - height / 2,
    width,
    height,
  }
}

/** Moves and zooms a photo so that it stays under the fingers. Positions are in slot units. */
export function movePhoto(photo: PlacedPhoto, slot: Rect, gesture: Gesture): PlacedPhoto {
  const zoom = clamp(photo.zoom * gesture.scale, MIN_ZOOM, MAX_ZOOM)
  const before = visibleRect(photo, slot)
  const after = visiblePart(photo, zoom, slot)

  const center = (axis: 'x' | 'y', side: 'width' | 'height', wish: number): number => {
    const from = (gesture.from[axis] - slot[axis]) / slot[side]
    const to = (gesture.to[axis] - slot[axis]) / slot[side]
    const touched = before[axis] + from * before[side]
    const moved = clampCenter(touched - (to - 0.5) * after[side], after[side])
    // Without a visible change on this axis the wish of the user stays as it was.
    return Math.abs(moved - (before[axis] + before[side] / 2)) < 1e-9 ? wish : moved
  }

  const centerX = center('x', 'width', photo.centerX)
  const centerY = center('y', 'height', photo.centerY)
  if (zoom === photo.zoom && centerX === photo.centerX && centerY === photo.centerY) return photo
  return { ...photo, zoom, centerX, centerY }
}
