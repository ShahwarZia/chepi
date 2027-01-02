import { expect, test } from 'vitest'
import { canvasSize, SHAPE_IDS } from './canvas'
import { buttonPoints, type CornerButton, type Outline } from './corners'
import type { Place } from './polaroids'

const canvas = { width: 2400, height: 3000 }
const outline: Outline = { distance: 40, minSide: 370, inset: 30, apart: 300 }
const ALL: CornerButton[] = ['copy', 'delete', 'edit', 'turn']

function place(x: number, y: number, { width = 800, height = 600, angle = 0 } = {}): Place {
  const frame = { x: x - width / 2, y: y - height / 2, width, height }
  return { frame, photo: frame, angle }
}
const points = (at: Place, buttons = ALL) => buttonPoints(buttons, at, canvas, outline)

test('inside the canvas, every button is on its own corner', () => {
  expect(points(place(1200, 1500))).toEqual({
    copy: { x: 760, y: 1160 },
    delete: { x: 1640, y: 1160 },
    edit: { x: 760, y: 1840 },
    turn: { x: 1640, y: 1840 },
  })
  expect(Object.keys(points(place(1200, 1500), ['turn']))).toEqual(['turn'])
})

test('over the edge, a button stays where the line meets the edge', () => {
  expect(points(place(2300, 1500))).toEqual({
    copy: { x: 1860, y: 1160 },
    delete: { x: 2370, y: 1160 },
    edit: { x: 1860, y: 1840 },
    turn: { x: 2370, y: 1840 },
  })
  // In the corner of the canvas, the fourth button stays in that corner.
  const { copy, delete: remove, edit, turn } = points(place(2300, 2900))
  expect(copy).toEqual({ x: 1860, y: 2560 })
  expect(remove).toEqual({ x: 2370, y: 2560 })
  expect(edit).toEqual({ x: 1860, y: 2970 })
  expect(turn).toEqual({ x: 2370, y: 2970 })
})

test('wherever something lies, all buttons are on the canvas and never cover each other', () => {
  for (let round = 0; round < 20_000; round++) {
    const size = canvasSize(SHAPE_IDS[round % SHAPE_IDS.length]!)
    const edge = (side: number) => (Math.random() < 0.3 ? Math.round(Math.random()) * side : Math.random() * side)
    const angle = Math.random() < 0.3 ? 90 * Math.floor(Math.random() * 4) : Math.random() * 360
    const long = () => 20 + Math.random() ** 2 * 5000
    const at = place(edge(size.width), edge(size.height), { width: long(), height: long(), angle })
    const found = Object.values(buttonPoints(ALL, at, size, outline))
    expect(found).toHaveLength(4)
    for (const [index, a] of found.entries()) {
      const where = JSON.stringify({ at, size, found })
      expect(Math.min(a.x, a.y, size.width - a.x, size.height - a.y), where).toBeGreaterThanOrEqual(30 - 1e-6)
      for (const b of found.slice(index + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y), where).toBeGreaterThan(299)
    }
  }
})
