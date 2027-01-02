import type { Rect, Size } from './canvas'
import type { Point } from './placement'
import { centerOf, type Place, turn } from './polaroids'

/** Each button belongs to one corner and never changes it. As directions from the centre of the frame. */
const CORNERS = { copy: [-1, -1], delete: [1, -1], turn: [1, 1], edit: [-1, 1] } as const
export type CornerButton = keyof typeof CORNERS

/** All lengths are in the units of the canvas. */
export type Outline = {
  /** From the sticker to the line around it */
  distance: number
  /** No side of the line is shorter, so that a small sticker has room for its buttons. */
  minSide: number
  /** From the edge of the canvas to the middle of a button */
  inset: number
  /** From the middle of one button to the next */
  apart: number
}

function clampInto({ x, y }: Point, area: Rect): Point {
  return {
    x: Math.min(Math.max(x, area.x), area.x + area.width),
    y: Math.min(Math.max(y, area.y), area.y + area.height),
  }
}

/** Where the way between two points first reaches the area, or null if it never does. */
function entry(from: Point, to: Point, area: Rect): Point | null {
  let [first, last] = [0, 1]
  for (const [start, way, min, max] of [
    [from.x, to.x - from.x, area.x, area.x + area.width],
    [from.y, to.y - from.y, area.y, area.y + area.height],
  ] as const) {
    if (Math.abs(way) < 1e-9) {
      if (start < min || start > max) return null
      continue
    }
    const [a, b] = [(min - start) / way, (max - start) / way]
    first = Math.max(first, Math.min(a, b))
    last = Math.min(last, Math.max(a, b))
  }
  return first <= last ? { x: from.x + (to.x - from.x) * first, y: from.y + (to.y - from.y) * first } : null
}

/** Pushes points that are too close away from each other. `corners` decide the direction if two are equal. */
function keepApart(points: Point[], corners: Point[], apart: number, area: Rect): Point[] {
  const result = [...points]
  for (let round = 0; round < 200; round++) {
    let moved = false
    for (let a = 0; a < result.length; a++) {
      for (let b = a + 1; b < result.length; b++) {
        let way = { x: result[b]!.x - result[a]!.x, y: result[b]!.y - result[a]!.y }
        const distance = Math.hypot(way.x, way.y)
        if (distance >= apart - 1e-6) continue
        if (distance < apart / 100) way = { x: corners[b]!.x - corners[a]!.x, y: corners[b]!.y - corners[a]!.y }
        const length = Math.hypot(way.x, way.y)
        // A little more than needed, so that this ends after a few rounds
        const push = ((apart - distance) / 2 + apart / 100) / length
        result[a] = clampInto({ x: result[a]!.x - way.x * push, y: result[a]!.y - way.y * push }, area)
        result[b] = clampInto({ x: result[b]!.x + way.x * push, y: result[b]!.y + way.y * push }, area)
        moved = true
      }
    }
    if (!moved) break
  }
  return result
}

/**
 * The middle of each button. If its corner is outside the canvas, a button stays where the line around the
 * sticker meets the edge of the canvas, or in the corner of the canvas. So every button can always be used.
 */
export function buttonPoints<Button extends CornerButton>(
  buttons: readonly Button[],
  { frame, angle }: Place,
  canvas: Size,
  { distance, minSide, inset, apart }: Outline,
): Record<Button, Point> {
  const area = { x: inset, y: inset, width: canvas.width - 2 * inset, height: canvas.height - 2 * inset }
  const center = centerOf(frame)
  const half = (side: number) => Math.max(side / 2 + distance, minSide / 2)
  const corner = (x: number, y: number) =>
    turn({ x: center.x + x * half(frame.width), y: center.y + y * half(frame.height) }, center, angle)

  const corners = buttons.map((button) => {
    const [x, y] = CORNERS[button]
    return corner(x, y)
  })
  const visible = buttons.map((button, index) => {
    const [x, y] = CORNERS[button]
    const own = corners[index]!
    const meeting = [corner(-x, y), corner(x, -y)].flatMap((next) => entry(own, next, area) ?? [])
    const far = (point: Point) => Math.hypot(point.x - own.x, point.y - own.y)
    return meeting.sort((a, b) => far(a) - far(b))[0] ?? clampInto(own, area)
  })
  const points = keepApart(visible, corners, apart, area)
  return Object.fromEntries(buttons.map((button, index) => [button, points[index]!])) as Record<Button, Point>
}
