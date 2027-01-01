import { expect, test } from 'vitest'
import { GRIDS } from '../layouts/grids'
import { canvasSize, type Rect, SHAPE_IDS } from './canvas'
import { slotRects } from './grid'
import { MAX_ZOOM, MIN_ZOOM, movePhoto, placeInMiddle, visibleRect } from './placement'
import { seededRandom } from './random.test-helper'

const LANDSCAPE = { id: 'a', width: 3000, height: 2000 }
const SLOT: Rect = { x: 100, y: 200, width: 600, height: 600 }
const drag = (x: number, y: number) => ({ from: { x: 400, y: 500 }, to: { x: 400 + x, y: 500 + y }, scale: 1 })

function expectFull(visible: Rect, photo: { width: number; height: number }, slot: Rect) {
  const rounding = 1e-9
  expect(visible.x).toBeGreaterThanOrEqual(-rounding)
  expect(visible.y).toBeGreaterThanOrEqual(-rounding)
  expect(visible.x + visible.width).toBeLessThanOrEqual(1 + rounding)
  expect(visible.y + visible.height).toBeLessThanOrEqual(1 + rounding)
  expect(visible.width).toBeGreaterThan(0)
  // Not stretched: the visible part has the same proportions as the slot.
  const scaleX = slot.width / (visible.width * photo.width)
  const scaleY = slot.height / (visible.height * photo.height)
  expect(scaleX / scaleY).toBeCloseTo(1, 9)
}

test('a photo always fills its slot, for random photos, slots, drags and zooms', () => {
  const random = seededRandom(1)
  for (let round = 0; round < 3000; round++) {
    const shape = SHAPE_IDS[Math.floor(random(0, SHAPE_IDS.length))]!
    const grid = GRIDS[Math.floor(random(0, GRIDS.length))]!.arrangement
    const rects = slotRects(grid, { gap: random(0, 0.05), edge: random(0, 0.05) }, canvasSize(shape))
    const photo = { id: 'a', width: Math.round(random(1, 3000)), height: Math.round(random(1, 3000)) }
    let placed = placeInMiddle(photo)
    for (let step = 0; step < 12; step++) {
      // Another slot in every step, as if the layout changed in between
      const slot = rects[Math.floor(random(0, rects.length))]!
      expectFull(visibleRect(placed, slot), photo, slot)
      placed = movePhoto(placed, slot, {
        from: { x: random(-500, 3500), y: random(-500, 3500) },
        to: { x: random(-500, 3500), y: random(-500, 3500) },
        scale: random(0.2, 5),
      })
      expect(placed.zoom).toBeGreaterThanOrEqual(MIN_ZOOM)
      expect(placed.zoom).toBeLessThanOrEqual(MAX_ZOOM)
      expectFull(visibleRect(placed, slot), photo, slot)
    }
  }
})

test('without zoom a photo moves only along its longer side', () => {
  const moved = movePhoto(placeInMiddle(LANDSCAPE), SLOT, drag(-60, -60))
  expect(moved.centerY).toBe(0.5)
  // The photo is 900 wide in this slot, so 60 are a fifteenth of it.
  expect(moved.centerX).toBeCloseTo(0.5 + 60 / 900, 9)
})

test('a zoomed photo moves in every direction', () => {
  const moved = movePhoto({ ...placeInMiddle(LANDSCAPE), zoom: 2 }, SLOT, drag(-60, 30))
  expect(moved.centerX).toBeCloseTo(0.5 + 60 / 1800, 9)
  expect(moved.centerY).toBeCloseTo(0.5 - 30 / 1200, 9)
})

test('zooming keeps the point between the fingers in place', () => {
  const photo = placeInMiddle(LANDSCAPE)
  const point = { x: 250, y: 650 }
  const zoomed = movePhoto(photo, SLOT, { from: point, to: point, scale: 2.5 })
  const touched = (placed: typeof photo) => {
    const visible = visibleRect(placed, SLOT)
    return visible.x + ((point.x - SLOT.x) / SLOT.width) * visible.width
  }
  expect(zoomed.zoom).toBe(2.5)
  expect(touched(zoomed)).toBeCloseTo(touched(photo), 9)
})

test('a drag that changes nothing returns the same photo', () => {
  const photo = placeInMiddle(LANDSCAPE)
  expect(movePhoto(photo, SLOT, drag(0, 80))).toBe(photo)
})

test('the chosen centre comes back when the slot allows it again', () => {
  const photo = { ...placeInMiddle(LANDSCAPE), centerX: 0.9 }
  const narrow = { ...SLOT, width: 90 }
  const wide = { ...SLOT, width: 900 }
  const middle = (slot: Rect) => {
    const visible = visibleRect(photo, slot)
    return visible.x + visible.width / 2
  }
  expect(middle(narrow)).toBeCloseTo(0.9, 9)
  expect(middle(wide)).toBeCloseTo(0.5, 9)
  expect(movePhoto(photo, wide, drag(40, 0)).centerX).toBe(0.9)
})
