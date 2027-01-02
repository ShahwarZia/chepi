import { expect, test } from 'vitest'
import { type CornerButton, buttonCorners } from './corners'
import type { Place } from './polaroids'

const canvas = { width: 2400, height: 3000 }
const outline = { distance: 40, minSide: 370 }
const ALL: CornerButton[] = ['copy', 'delete', 'edit', 'turn']

function place(x: number, y: number, { width = 600, height = 400, angle = 0 } = {}): Place {
  const frame = { x: x - width / 2, y: y - height / 2, width, height }
  return { frame, photo: frame, angle }
}
const corners = (at: Place, buttons = ALL) => buttonCorners(buttons, at, canvas, outline)

test('in the middle of the canvas, every button has its own corner', () => {
  const wanted = { delete: 'top-right', turn: 'bottom-right', edit: 'bottom-left', copy: 'top-left' }
  expect(corners(place(1200, 1500))).toEqual(wanted)
  expect(corners(place(1200, 1500, { angle: 30 }))).toEqual(wanted)
  expect(corners(place(1200, 1500), ['turn'])).toEqual({ turn: 'bottom-right' })
  expect(corners(place(1200, 1500), ['turn', 'delete', 'copy'])).toEqual({
    delete: 'top-right',
    turn: 'bottom-right',
    copy: 'top-left',
  })
})

test('delete and turn choose first, and copy is hidden before the pencil', () => {
  // Only the left corners are on the canvas.
  expect(corners(place(2300, 1500))).toEqual({ delete: 'top-left', turn: 'bottom-left' })
  // Three corners: only the top right one of the turned text is outside.
  const three = corners(place(2250, 1500, { width: 400, height: 400, angle: 45 }))
  expect(three).toEqual({ delete: 'top-left', turn: 'bottom-right', edit: 'bottom-left' })
  // The same for a sticker, which has no pencil. So there is a place for copy.
  expect(corners(place(2250, 1500, { width: 400, height: 400, angle: 45 }), ['copy', 'delete', 'turn'])).toEqual({
    delete: 'top-left',
    turn: 'bottom-right',
    copy: 'bottom-left',
  })
  // Without a free corner, only the two that are always needed stay.
  expect(Object.keys(corners(place(1200, 1500, { width: 5000, height: 5000 }))).sort()).toEqual(['delete', 'turn'])
})

test('two buttons never share a corner, wherever a sticker or a text is', () => {
  for (let round = 0; round < 2000; round++) {
    const size = { width: 30 + Math.random() * 3000, height: 30 + Math.random() * 3000, angle: Math.random() * 360 }
    const found = Object.values(corners(place(Math.random() * 2400, Math.random() * 3000, size)))
    expect(new Set(found).size).toBe(found.length)
    expect(found.length).toBeGreaterThanOrEqual(2)
  }
})

test('the buttons of a small text are further away from it, so they also leave the canvas earlier', () => {
  const small = { width: 60, height: 60 }
  expect(corners(place(1200, 100, small))).toEqual({ delete: 'bottom-left', turn: 'bottom-right' })
  expect(Object.keys(corners(place(1200, 200, small)))).toHaveLength(4)
})
