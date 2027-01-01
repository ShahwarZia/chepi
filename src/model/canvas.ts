export const SHAPES = {
  '1:1': [1, 1],
  '4:5': [4, 5],
  '9:16': [9, 16],
  '2:3': [2, 3],
  '3:2': [3, 2],
} as const

export type Shape = keyof typeof SHAPES
export const SHAPE_IDS = Object.keys(SHAPES) as Shape[]
export const DEFAULT_SHAPE: Shape = '4:5'

/** Long side of the saved picture in pixels. The screen shows the same picture, only smaller. */
export const LONG_SIDE = 3000

export type Size = { width: number; height: number }
export type Rect = Size & { x: number; y: number }

export function canvasSize(shape: Shape, longSide = LONG_SIDE): Size {
  const [width, height] = SHAPES[shape]
  const scale = longSide / Math.max(width, height)
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}
