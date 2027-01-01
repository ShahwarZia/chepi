import { expect, test } from 'vitest'
import { GRIDS } from '../layouts/grids'
import { canvasSize, SHAPE_IDS, type Size } from './canvas'
import { type Grid, type GridSpacing, MIN_SLOT, slotRects } from './grid'
import { gridLines, type Line, moveLine } from './lines'
import { seededRandom } from './random.test-helper'

const SPACING = { gap: 0.02, edge: 0.02 }
const SQUARE = canvasSize('1:1')
const grid = (id: string) => GRIDS.find((layout) => layout.id === id)!.arrangement
const positionOf = (of: Grid, line: Line) =>
  gridLines(of, SPACING, SQUARE).find((other) => JSON.stringify(other.line) === JSON.stringify(line))!.segment.position

/** Walks over the grid: each slot must start exactly one line after the one before. */
function expectNoGaps(of: Grid, spacing: GridSpacing, canvas: Size) {
  const short = Math.min(canvas.width, canvas.height)
  const [gap, edge] = [spacing.gap * short, spacing.edge * short]
  const rects = slotRects(of, spacing, canvas).map((rect) =>
    of.direction === 'rows'
      ? { across: rect.x, along: rect.y, wide: rect.width, high: rect.height }
      : { across: rect.y, along: rect.x, wide: rect.height, high: rect.width },
  )
  const [acrossEnd, alongEnd] = of.direction === 'rows' ? [canvas.width, canvas.height] : [canvas.height, canvas.width]
  let along = edge
  for (const band of of.bands) {
    const slots = rects.splice(0, band.cells.length)
    let across = edge
    for (const slot of slots) {
      expect(slot.across).toBeCloseTo(across, 5)
      expect(slot.along).toBeCloseTo(along, 5)
      expect(slot.high).toBeCloseTo(slots[0]!.high, 5)
      expect(Math.min(slot.wide, slot.high)).toBeGreaterThanOrEqual(MIN_SLOT * short - 1e-5)
      across += slot.wide + gap
    }
    expect(across - gap + edge).toBeCloseTo(acrossEnd, 5)
    along += slots[0]!.high + gap
  }
  expect(along - gap + edge).toBeCloseTo(alongEnd, 5)
}

test('no gaps, no overlaps, no tiny slots, for random lines, spacing and shapes in every grid', () => {
  const random = seededRandom(7)
  for (const layout of GRIDS) {
    for (let round = 0; round < 15; round++) {
      let current = layout.arrangement
      for (let step = 0; step < 12; step++) {
        // Another shape and spacing in every step, up to the limits of the style
        const canvas = canvasSize(SHAPE_IDS[Math.floor(random(0, SHAPE_IDS.length))]!)
        const spacing = { gap: random(0, 0.06), edge: random(0, 0.06) }
        const lines = gridLines(current, spacing, canvas)
        const line = lines[Math.floor(random(0, lines.length))]?.line
        if (line) current = moveLine(current, spacing, canvas, line, random(-500, 3500), random(0, 60)).grid
        expectNoGaps(current, spacing, canvas)
      }
    }
  }
})

test('a line inside a row changes only the two photos next to it', () => {
  const before = slotRects(grid('rows-3-3'), SPACING, SQUARE)
  const line: Line = { kind: 'cell', band: 1, index: 0 }
  const moved = moveLine(grid('rows-3-3'), SPACING, SQUARE, line, 800, 0).grid
  const after = slotRects(moved, SPACING, SQUARE)
  expect(positionOf(moved, line)).toBeCloseTo(800, 6)
  for (const index of [0, 1, 2, 5]) {
    for (const side of ['x', 'y', 'width', 'height'] as const) {
      expect(after[index]![side]).toBeCloseTo(before[index]![side], 6)
    }
  }
})

test('the line between rows moves across the full width', () => {
  const moved = moveLine(grid('rows-2-3'), SPACING, SQUARE, { kind: 'band', index: 0 }, 1000, 50)
  const rects = slotRects(moved.grid, SPACING, SQUARE)
  expect(rects.slice(0, 2).map((rect) => rect.y + rect.height)).toEqual([expect.closeTo(970), expect.closeTo(970)])
  expect(rects.slice(2).map((rect) => rect.y)).toEqual([expect.closeTo(1030), expect.closeTo(1030), expect.closeTo(1030)])
  expect(moved.guide).toBeNull()
})

test.each(['rows', 'columns'] as const)('a line snaps to a neighbouring line only when it is close, in %s', (direction) => {
  const start: Grid = { ...grid('rows-2-2'), direction }
  const upper: Line = { kind: 'cell', band: 0, index: 0 }
  const lower: Line = { kind: 'cell', band: 1, index: 0 }
  const other = positionOf(start, upper)
  const apart = moveLine(start, SPACING, SQUARE, lower, other + 400, 40).grid

  const near = moveLine(apart, SPACING, SQUARE, lower, other + 39, 40)
  expect(positionOf(near.grid, lower)).toBeCloseTo(other, 6)
  expect(near.guide).toMatchObject({ upright: direction === 'rows', position: expect.closeTo(other, 6) })

  const far = moveLine(apart, SPACING, SQUARE, lower, other + 41, 40)
  expect(positionOf(far.grid, lower)).toBeCloseTo(other + 41, 6)
  expect(far.guide).toBeNull()

  // Snapped lines are not joined: moving one leaves the other where it is.
  const again = moveLine(near.grid, SPACING, SQUARE, upper, other - 300, 40).grid
  expect(positionOf(again, lower)).toBeCloseTo(other, 6)
  expect(positionOf(again, upper)).toBeCloseTo(other - 300, 6)
})

test('rows that are not neighbours do not snap', () => {
  const start = grid('rows-2-3-2')
  const line: Line = { kind: 'cell', band: 2, index: 0 }
  const apart = moveLine(start, SPACING, SQUARE, line, 1700, 0).grid
  const moved = moveLine(apart, SPACING, SQUARE, line, 1510, 40)
  expect(positionOf(moved.grid, line)).toBeCloseTo(1510, 6)
})

test('a small slot gets its size back when the lines become thinner again', () => {
  const canvas = canvasSize('4:5')
  const narrow = moveLine(grid('rows-1-4'), SPACING, canvas, { kind: 'cell', band: 1, index: 0 }, 0, 0).grid
  const width = () => slotRects(narrow, SPACING, canvas)[1]!.width
  const before = width()
  expect(before).toBeCloseTo(MIN_SLOT * canvas.width, 5)
  expect(slotRects(narrow, { gap: 0.06, edge: 0.06 }, canvas)[1]!.width).toBeCloseTo(before, 5)
  expect(width()).toBe(before)
})
