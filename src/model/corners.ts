import type { Size } from './canvas'
import { centerOf, type Place, turn } from './polaroids'

/** From the centre of a frame, as directions */
const CORNERS = { 'top-right': [1, -1], 'top-left': [-1, -1], 'bottom-left': [-1, 1], 'bottom-right': [1, 1] } as const
export type Corner = keyof typeof CORNERS
export type CornerButton = 'delete' | 'turn' | 'edit' | 'copy'

/** Where each button wants to be. The first ones in this list choose first. */
const WISHES: Record<CornerButton, Corner[]> = {
  delete: ['top-right', 'top-left', 'bottom-left', 'bottom-right'],
  turn: ['bottom-right', 'bottom-left', 'top-right', 'top-left'],
  edit: ['bottom-left', 'top-left', 'bottom-right', 'top-right'],
  copy: ['top-left', 'bottom-left', 'top-right', 'bottom-right'],
}

/** The line around a sticker, in pixels of the screen */
export type Outline = {
  /** From the sticker to the line */
  distance: number
  /** No side of the line is shorter, so that the buttons on its corners keep away from each other. */
  minSide: number
}

function isReachable(corner: Corner, { frame, angle }: Place, canvas: Size, { distance, minSide }: Outline): boolean {
  const center = centerOf(frame)
  const [x, y] = CORNERS[corner]
  const half = (side: number) => Math.max(side / 2 + distance, minSide / 2)
  const point = turn({ x: center.x + x * half(frame.width), y: center.y + y * half(frame.height) }, center, angle)
  // The line around a sticker that fills the canvas lies a little outside. Half a unit is for rounding.
  const beyond = distance + 0.5
  return (
    point.x >= -beyond && point.x <= canvas.width + beyond && point.y >= -beyond && point.y <= canvas.height + beyond
  )
}

/**
 * The corner of each button. If a corner is outside the canvas, its button moves to a free one. Only
 * deleting and turning are always there: without a free corner, they stay outside.
 * `outline` is in the units of the canvas.
 */
export function buttonCorners(
  buttons: readonly CornerButton[],
  place: Place,
  canvas: Size,
  outline: Outline,
): Partial<Record<CornerButton, Corner>> {
  const corners: Partial<Record<CornerButton, Corner>> = {}
  const taken = new Set<Corner>()
  for (const button of Object.keys(WISHES) as CornerButton[]) {
    if (!buttons.includes(button)) continue
    const free = WISHES[button].filter((corner) => !taken.has(corner))
    const isNeeded = button === 'delete' || button === 'turn'
    const corner = free.find((wish) => isReachable(wish, place, canvas, outline)) ?? (isNeeded ? free[0] : undefined)
    if (!corner) continue
    corners[button] = corner
    taken.add(corner)
  }
  return corners
}
