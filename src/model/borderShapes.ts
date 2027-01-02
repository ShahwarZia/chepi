import type { Size } from './canvas'
import { type Grid, type GridSpacing, measureGrid } from './grid'
import { filled, type Pattern, type PatternPath, patternPaths, SHAPE_DRAWINGS } from './patterns'

/** A heart or a star: its middle and its width. */
export type BorderShape = { x: number; y: number; size: number }

/** The width of a shape, as a fraction of the width of its border */
const SIZE = 2 / 3
/** From the middle of one shape to the next, in multiples of their size */
const DISTANCE = 2.4

/** A place on a border: how far along it, and the size of the shape there. */
type Spot = { at: number; size: number }

/**
 * Two lines that meet a border from both sides, almost at the same place, meet it only once. They do so
 * as long as they overlap. After that there is room for two shapes.
 */
function meetingPoints(positions: number[], width: number): number[] {
  const points: number[][] = []
  for (const position of [...positions].sort((a, b) => a - b)) {
    const last = points.at(-1)
    if (last && position - last[0]! < width) last.push(position)
    else points.push([position])
  }
  return points.map((near) => near.reduce((sum, position) => sum + position, 0) / near.length)
}

/** The shapes between two spots, with the same free space everywhere. The spots can be larger or smaller. */
function between(from: Spot, to: Spot, size: number): Spot[] {
  const free = to.at - from.at - (from.size + to.size) / 2
  const space = (DISTANCE - 1) * size
  const count = Math.max(0, Math.round((free - space) / (size + space)))
  const even = (free - count * size) / (count + 1)
  const first = from.at + from.size / 2 + even + size / 2
  return Array.from({ length: count }, (_, index) => ({ at: first + index * (size + even), size }))
}

/** All shapes of one border, without the two ends. */
function alongBorder(from: Spot, to: Spot, stops: number[], size: number): Spot[] {
  const fixed = [from, ...stops.map((at) => ({ at, size })), to]
  return fixed.slice(1).flatMap((spot, index) => {
    const shapes = between(fixed[index]!, spot, size)
    return index < stops.length ? [...shapes, spot] : shapes
  })
}

/**
 * The places of hearts and stars in a grid: one row in the middle of every border, and exactly one shape
 * where borders meet. So no photo ever covers one.
 */
export function borderShapes(grid: Grid, spacing: GridSpacing, canvas: Size): BorderShape[] {
  const { inRows, edge, gap, across, along, bands, cells } = measureGrid(grid, spacing, canvas)
  const outer = edge * SIZE
  const inner = gap * SIZE
  const middles = (spans: { start: number; length: number }[]) =>
    gap > 0 ? spans.slice(0, -1).map(({ start, length }) => start + length + gap / 2) : []
  const bandLines = middles(bands)
  const cellLines = cells.map(middles)
  // Without an outer border, its size is 0 and the lines end at the edge of the canvas.
  const near: Spot = { at: edge / 2, size: outer }
  const end = (length: number): Spot => ({ at: length - edge / 2, size: outer })

  const shapes: BorderShape[] = []
  const add = (spots: Spot[], position: number, followsBands: boolean) => {
    for (const { at, size } of spots) {
      shapes.push(followsBands === inRows ? { x: at, y: position, size } : { x: position, y: at, size })
    }
  }

  if (edge > 0) {
    for (const [position, lines] of [[near.at, cellLines[0]!], [end(along).at, cellLines.at(-1)!]] as const) {
      add([near, ...alongBorder(near, end(across), lines, outer), end(across)], position, true)
    }
    for (const position of [near.at, end(across).at]) {
      add(alongBorder(near, end(along), bandLines, outer), position, false)
    }
  }
  for (const [index, position] of bandLines.entries()) {
    const stops = meetingPoints([...cellLines[index]!, ...cellLines[index + 1]!], gap)
    add(alongBorder(near, end(across), stops, inner), position, true)
  }
  for (const [index, lines] of cellLines.entries()) {
    const before = index === 0 ? near : { at: bandLines[index - 1]!, size: inner }
    const after = index === cellLines.length - 1 ? end(along) : { at: bandLines[index]!, size: inner }
    for (const position of lines) add(alongBorder(before, after, [], inner), position, false)
  }
  return shapes
}

/**
 * What has to be drawn on the colour of a collage, for the screen and the saved picture. `grid` is null
 * for all other layouts. `area` is in the units of the patterns.
 */
export function backgroundPaths(
  grid: Grid | null,
  { pattern, gap, edge }: GridSpacing & { pattern: Pattern | null },
  area: Size,
): PatternPath[] {
  if (!pattern) return []
  const draw = SHAPE_DRAWINGS[pattern]
  if (!grid || !draw) return patternPaths(pattern, area)
  return [filled(borderShapes(grid, { gap, edge }, area).map(({ x, y, size }) => draw(x, y, size)).join(''))]
}
