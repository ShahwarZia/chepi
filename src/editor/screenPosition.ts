import { canvasSize, type Shape } from '../model/canvas'
import type { Point } from '../model/placement'

/** A finger that moves less than this is a tap. */
export const TAP_DISTANCE = 6

/** So far from the end of a tilted line its handle lies, in pixels. */
export const HANDLE_INSET = 19

/** How many units of the collage one pixel on the screen is. */
export function unitsPerPixel(frame: DOMRect | undefined, shape: Shape): number {
  return frame && frame.width > 0 ? canvasSize(shape).width / frame.width : 1
}

export function toCanvas(frame: DOMRect | undefined, shape: Shape, { x, y }: Point): Point {
  const scale = unitsPerPixel(frame, shape)
  return { x: (x - (frame?.x ?? 0)) * scale, y: (y - (frame?.y ?? 0)) * scale }
}
