import { describe, expect, test } from 'vitest'
import { canvasSize, type Rect, SHAPE_IDS } from '../model/canvas'
import { slotRects } from '../model/grid'
import { GRIDS } from './grids'

const SPACING = { gap: 0.02, edge: 0.02 }

// Copied from the table in docs/spec.md: direction, photos in each row or column, their sizes.
const SPEC: Record<number, [string, number[], number[]?][]> = {
  1: [['rows', [1]]],
  2: [['rows', [2]], ['columns', [2]]],
  3: [['columns', [1, 2]], ['rows', [1, 2]], ['rows', [3]], ['columns', [3]]],
  4: [['rows', [2, 2]], ['rows', [1, 3], [2, 1]], ['columns', [1, 3], [2, 1]]],
  5: [['rows', [2, 3]], ['columns', [2, 3]], ['rows', [1, 4], [2, 1]]],
  6: [['rows', [2, 2, 2]], ['rows', [3, 3]], ['rows', [1, 2, 3], [1.4, 1, 1]]],
  7: [['rows', [2, 3, 2]], ['columns', [2, 3, 2]]],
  8: [['rows', [2, 3, 3]], ['columns', [3, 2, 3]]],
  9: [['rows', [3, 3, 3]], ['rows', [2, 3, 4]]],
}

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

test('there are 22 grids with different ids', () => {
  expect(GRIDS).toHaveLength(22)
  expect(new Set(GRIDS.map((grid) => grid.id)).size).toBe(22)
})

describe.each(SHAPE_IDS)('shape %s', (shape) => {
  const canvas = canvasSize(shape)
  const space = 0.02 * Math.min(canvas.width, canvas.height)

  test.each(Object.entries(SPEC))('%s photos: every grid matches the specification', (photos, expected) => {
    const layouts = GRIDS.filter((grid) => grid.photos === Number(photos))
    expect(layouts).toHaveLength(expected.length)

    expected.forEach(([direction, counts, sizes = counts.map(() => 1)], index) => {
      const rects = slotRects(layouts[index]!.arrangement, SPACING, canvas)
      expect(rects).toHaveLength(Number(photos))

      const inRows = direction === 'rows'
      const along = inRows ? canvas.height : canvas.width
      const across = inRows ? canvas.width : canvas.height
      const bandSpace = along - space * (counts.length + 1)
      const total = sizes.reduce((sum, size) => sum + size, 0)

      const remaining = [...rects]
      let bandStart = space
      counts.forEach((count, band) => {
        const bandLength = (bandSpace * sizes[band]!) / total
        const cellLength = (across - space * (count + 1)) / count
        remaining.splice(0, count).forEach((rect, cell) => {
          const cellStart = space + cell * (cellLength + space)
          expect(inRows ? rect.y : rect.x).toBeCloseTo(bandStart, 6)
          expect(inRows ? rect.height : rect.width).toBeCloseTo(bandLength, 6)
          expect(inRows ? rect.x : rect.y).toBeCloseTo(cellStart, 6)
          expect(inRows ? rect.width : rect.height).toBeCloseTo(cellLength, 6)
        })
        bandStart += bandLength + space
      })
      expect(bandStart).toBeCloseTo(along, 6)
    })
  })

  test('no two photos overlap', () => {
    for (const { arrangement } of GRIDS) {
      const rects = slotRects(arrangement, SPACING, canvas)
      rects.forEach((rect, index) => {
        for (const other of rects.slice(index + 1)) expect(overlaps(rect, other)).toBe(false)
      })
    }
  })
})
