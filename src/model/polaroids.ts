import type { Rect, Size } from './canvas'
import type { Gesture, Point } from './placement'

/**
 * A Polaroid. The centre is a fraction of the canvas, `size` is the width of the white frame as a
 * fraction of the short side, and `angle` is in degrees, clockwise.
 */
export type Frame = { centerX: number; centerY: number; size: number; angle: number }

/** `order` lists the frames from the back to the front. The photos keep their own order. */
export type Polaroids = { direction: 'free'; frames: Frame[]; order: number[] }

/** Proportions from docs/design.html. All lengths are fractions of the width of the frame. */
export const POLAROID = {
  border: 4 / 70,
  photo: 62 / 70,
  height: 78 / 70,
  color: '#ffffff',
  shadow: { offset: 2 / 70, blur: 3 / 70, color: '#000000', opacity: 0.22 },
} as const

export type Limits = { min: number; max: number }

/** As small as the smallest slot of a grid, and large enough to fill the canvas with one photo. */
export const POLAROID_LIMITS: Limits = { min: 0.15, max: 2 }
const STRAIGHT = 4

/** What the fingers did. `angle` is null if they cannot turn anything, as with one finger. */
export type FrameGesture = Gesture & { angle: number | null }

/** The space of a frame and its photo before it is turned around the centre of the frame. */
export type Place = { frame: Rect; photo: Rect; angle: number }

export function centerOf(rect: Rect): Point {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
}

export function turn(point: Point, around: Point, degrees: number): Point {
  const radians = (degrees * Math.PI) / 180
  const [sin, cos] = [Math.sin(radians), Math.cos(radians)]
  const [x, y] = [point.x - around.x, point.y - around.y]
  return { x: around.x + x * cos - y * sin, y: around.y + x * sin + y * cos }
}

/** The size of the upright box around a turned frame */
export function turnedSize({ width, height }: Size, degrees: number): Size {
  const radians = (degrees * Math.PI) / 180
  const [sin, cos] = [Math.abs(Math.sin(radians)), Math.abs(Math.cos(radians))]
  return { width: width * cos + height * sin, height: width * sin + height * cos }
}

export function contains({ frame, angle }: Place, point: Point): boolean {
  const { x, y } = turn(point, centerOf(frame), -angle)
  return x >= frame.x && x <= frame.x + frame.width && y >= frame.y && y <= frame.y + frame.height
}

export function framePlace(frame: Frame, canvas: Size): Place {
  const width = frame.size * Math.min(canvas.width, canvas.height)
  const height = width * POLAROID.height
  const x = frame.centerX * canvas.width - width / 2
  const y = frame.centerY * canvas.height - height / 2
  const side = width * POLAROID.photo
  return {
    frame: { x, y, width, height },
    photo: { x: x + width * POLAROID.border, y: y + width * POLAROID.border, width: side, height: side },
    angle: frame.angle,
  }
}

/** Between -180 and 180 degrees. */
export function normalAngle(degrees: number): number {
  return degrees - 360 * Math.round(degrees / 360)
}

function clickToStraight(degrees: number): number {
  const straight = Math.round(degrees / 90) * 90
  return normalAngle(Math.abs(degrees - straight) <= STRAIGHT ? straight : degrees)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

/** Moves, resizes and turns a frame with the fingers. Its centre always stays on the canvas. */
export function moveFrame<T extends Frame>(
  frame: T,
  canvas: Size,
  { from, to, scale, angle }: FrameGesture,
  { min, max }: Limits,
): T {
  const size = clamp(frame.size * scale, min, max)
  const newAngle = angle === null ? frame.angle : clickToStraight(frame.angle + angle)
  // Around its own centre, not around the fingers: they can be far away, and it would fly off.
  const center = {
    x: frame.centerX * canvas.width + to.x - from.x,
    y: frame.centerY * canvas.height + to.y - from.y,
  }
  const moved: Frame = {
    centerX: clamp(center.x / canvas.width, 0, 1),
    centerY: clamp(center.y / canvas.height, 0, 1),
    size,
    angle: newAngle,
  }
  const same = (Object.keys(moved) as (keyof Frame)[]).every((key) => Math.abs(moved[key] - frame[key]) < 1e-9)
  return same ? frame : { ...frame, ...moved }
}

/** Whether two frames could cover each other. Compares circles around them, which is close enough. */
export function mayTouch({ frame: a }: Place, { frame: b }: Place): boolean {
  const [one, other] = [centerOf(a), centerOf(b)]
  const radii = (Math.hypot(a.width, a.height) + Math.hypot(b.width, b.height)) / 2
  return Math.hypot(one.x - other.x, one.y - other.y) < radii
}

/** Nothing changes if no other frame lies above it: a tap would then be an invisible undo step. */
export function bringToFront(polaroids: Polaroids, index: number, canvas: Size): Polaroids {
  const { frames, order } = polaroids
  const frame = frames[index]
  if (!frame) return polaroids
  const place = framePlace(frame, canvas)
  const above = order.slice(order.indexOf(index) + 1)
  const isCovered = above.some((other) => mayTouch(place, framePlace(frames[other]!, canvas)))
  return isCovered ? { ...polaroids, order: [...order.filter((other) => other !== index), index] } : polaroids
}
