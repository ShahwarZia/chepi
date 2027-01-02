import { expect, test } from 'vitest'
import { GRIDS } from '../layouts/grids'
import { backgroundPaths, type BorderShape, borderShapes } from './borderShapes'
import { SHAPE_IDS } from './canvas'
import { type Grid, slotRects } from './grid'
import { gridLines, moveLine } from './lines'
import { patternArea, patternPaths } from './patterns'

const grid = (id: string) => GRIDS.find((layout) => layout.id === id)!.arrangement
const area = patternArea('4:5')
const at = (shapes: BorderShape[], x: number, y: number) =>
  shapes.filter((shape) => Math.hypot(shape.x - x, shape.y - y) < 0.01)

/** Moves every line somewhere, as a user could do it. */
function dragged(start: Grid, spacing: { gap: number; edge: number }, canvas = area): Grid {
  return gridLines(start, spacing, canvas).reduce((current, { line }) => {
    const position = Math.random() * Math.max(canvas.width, canvas.height)
    return moveLine(current, spacing, canvas, line, position, 5).grid
  }, start)
}

test('shapes never touch each other, no photo covers one, and all lie on the canvas', () => {
  const widths = [0, 0.005, 0.02, 0.06]
  for (const shape of SHAPE_IDS) {
    const canvas = patternArea(shape)
    for (const { id, arrangement } of GRIDS) {
      for (const gap of widths) {
        for (const edge of widths) {
          const spacing = { gap, edge }
          const moved = dragged(arrangement, spacing, canvas)
          const name = `${id} in ${shape} with ${gap} and ${edge}`
          const shapes = borderShapes(moved, spacing, canvas)
          const sorted = [...shapes].sort((a, b) => a.x - b.x)
          const largest = Math.max(gap, edge) * 732
          let touching = 0
          for (const [index, a] of sorted.entries()) {
            for (let next = index + 1; next < sorted.length && sorted[next]!.x - a.x < largest; next++) {
              const b = sorted[next]!
              // A star is a little higher than wide.
              if (Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) < ((a.size + b.size) / 2) * 1.1) touching++
            }
          }
          expect(touching, name).toBe(0)
          const rects = slotRects(moved, spacing, canvas)
          const isCovered = ({ x, y, size }: BorderShape) =>
            rects.some(
              (rect) =>
                x + size * 0.53 > rect.x &&
                x - size * 0.53 < rect.x + rect.width &&
                y + size * 0.53 > rect.y &&
                y - size * 0.53 < rect.y + rect.height,
            )
          expect(shapes.filter(isCovered), name).toEqual([])
          const isOutside = ({ x, y, size }: BorderShape) =>
            Math.min(x, y, canvas.width - x, canvas.height - y) < size / 2
          expect(shapes.filter(isOutside), name).toEqual([])
          expect(shapes.length === 0, name).toBe(edge === 0 && (gap === 0 || id === 'single'))
        }
      }
    }
  }
})

test('there is exactly one shape where borders meet, and even distances between them', () => {
  const spacing = { gap: 0.04, edge: 0.04 }
  const shapes = borderShapes(grid('rows-2-2'), spacing, area)
  const edge = 0.02 * 732
  const [right, bottom] = [area.width - edge, area.height - edge]
  const [x, y] = [area.width / 2, area.height / 2]
  for (const [a, b] of [[edge, edge], [right, edge], [edge, bottom], [right, bottom]] as const)
    expect(at(shapes, a, b)).toHaveLength(1)
  for (const [a, b] of [[x, edge], [x, bottom], [edge, y], [right, y], [x, y]] as const)
    expect(at(shapes, a, b)).toHaveLength(1)

  const row = shapes.filter((shape) => Math.abs(shape.y - edge) < 0.01).sort((a, b) => a.x - b.x)
  const size = (0.04 * 732 * 2) / 3
  const distances = row.slice(1).map((shape, index) => (shape.x - row[index]!.x) / size)
  expect(row.every((shape) => Math.abs(shape.size - size) < 1e-9)).toBe(true)
  for (const distance of distances) {
    expect(distance).toBeCloseTo(distances[0]!, 6)
    expect(Math.abs(distance - 2.4)).toBeLessThan(0.2)
  }
})

test('two lines that meet a border from both sides share a shape until there is room for two', () => {
  const spacing = { gap: 0.04, edge: 0.04 }
  const width = 0.04 * 732
  const middle = (apart: number) => {
    const line = { kind: 'cell', band: 0, index: 0 } as const
    const moved = moveLine(grid('rows-2-2'), spacing, area, line, area.width / 2 - apart, 0).grid
    const shapes = borderShapes(moved, spacing, area).filter(({ y }) => Math.abs(y - area.height / 2) < 0.01)
    return shapes.filter(({ x }) => x > area.width / 2 - apart - 1 && x < area.width / 2 + 1).map(({ x }) => x)
  }
  expect(middle(width * 0.9)).toHaveLength(1)
  expect(middle(width * 0.9)[0]).toBeCloseTo(area.width / 2 - width * 0.45, 6)
  const two = middle(width * 1.1).sort((a, b) => a - b)
  expect(two).toHaveLength(2)
  expect(two[1]! - two[0]!).toBeCloseTo(width * 1.1, 6)
})

test('each border has its own size, and none without a width', () => {
  const sizes = (gap: number, edge: number) =>
    new Set(borderShapes(grid('rows-2-3'), { gap, edge }, area).map(({ size }) => Math.round(size * 100) / 100))
  expect(sizes(0.03, 0.06)).toEqual(new Set([29.28, 14.64]))
  expect(sizes(0, 0.03)).toEqual(new Set([14.64]))
  expect(sizes(0.03, 0)).toEqual(new Set([14.64]))
  expect(sizes(0, 0)).toEqual(new Set())
})

test('only hearts and stars in grids leave the even pattern', () => {
  const spacing = { gap: 0.02, edge: 0.02 }
  const single = grid('single')
  expect(backgroundPaths(single, { ...spacing, pattern: null }, area)).toEqual([])
  expect(backgroundPaths(single, { ...spacing, pattern: 'dots' }, area)).toEqual(patternPaths('dots', area))
  for (const pattern of ['hearts', 'stars'] as const) {
    expect(backgroundPaths(null, { ...spacing, pattern }, area)).toEqual(patternPaths(pattern, area))
    const [path] = backgroundPaths(single, { ...spacing, pattern }, area)
    expect(path!.d.match(/M/g)).toHaveLength(borderShapes(single, spacing, area).length)
    expect(path!.d).toMatch(/^M[-\d. MLacz]+$/)
  }
})
