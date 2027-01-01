import { describe, expect, test } from 'vitest'
import { POLAROID_LAYOUTS } from '../layouts/polaroids'
import { canvasSize, SHAPE_IDS } from './canvas'
import {
  bringSlotToFront,
  collagePlaces,
  completeCollage,
  createCollage,
  drawOrder,
  movePhotoInSlot,
  movePolaroid,
  slotAt,
} from './collage'
import { centerOf, type Frame, moveFrame, POLAROID_LIMITS, turn } from './polaroids'

const random = (min: number, max: number) => min + Math.random() * (max - min)
const CANVAS = canvasSize('4:5')
const frame: Frame = { centerX: 0.5, centerY: 0.5, size: 0.4, angle: 10 }
const middle = { x: 1200, y: 1500 }
const still = { from: middle, to: middle, scale: 1, angle: null }
const layout = (photos: number) => POLAROID_LAYOUTS[photos - 1]!
const collage = (photos: number) => createCollage(layout(photos).id, layout(photos).arrangement)

describe('layouts', () => {
  test('there is one for each number from 1 to 9, and every frame is slightly tilted', () => {
    expect(POLAROID_LAYOUTS.map(({ photos }) => photos)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(new Set(POLAROID_LAYOUTS.map(({ id }) => id)).size).toBe(9)
    for (const { arrangement, photos } of POLAROID_LAYOUTS) {
      if (arrangement.direction !== 'free') throw new Error('Not a Polaroid layout')
      expect(arrangement.frames).toHaveLength(photos)
      for (const { angle } of arrangement.frames) {
        expect(Math.abs(angle)).toBeGreaterThan(4)
        expect(Math.abs(angle)).toBeLessThan(10)
      }
    }
  })

  test.each(SHAPE_IDS)('in %s, most of every photo can be seen', (shape) => {
    for (const { id, arrangement, photos } of POLAROID_LAYOUTS) {
      const collage = createCollage(id, arrangement, shape)
      collagePlaces(collage).forEach(({ photo, frame, angle }, slot) => {
        let seen = 0
        for (let x = 0.05; x < 1; x += 0.1) {
          for (let y = 0.05; y < 1; y += 0.1) {
            const point = { x: photo.x + photo.width * x, y: photo.y + photo.height * y }
            if (slotAt(collage, turn(point, centerOf(frame), angle)) === slot) seen++
          }
        }
        expect(seen, `${photos} photos, number ${slot + 1}`).toBeGreaterThan(70)
      })
    }
  })
})

describe('moving a frame', () => {
  test('the centre stays on the canvas and the size in its limits, whatever the fingers do', () => {
    for (let round = 0; round < 300; round++) {
      const canvas = canvasSize(SHAPE_IDS[round % SHAPE_IDS.length]!)
      let current = frame
      for (let step = 0; step < 20; step++) {
        const point = () => ({ x: random(-4000, 7000), y: random(-4000, 7000) })
        const angle = Math.random() < 0.3 ? null : random(-180, 180)
        current = moveFrame(current, canvas, { from: point(), to: point(), scale: random(0, 6), angle }, POLAROID_LIMITS)
        expect(current.centerX).toBeGreaterThanOrEqual(0)
        expect(current.centerX).toBeLessThanOrEqual(1)
        expect(current.centerY).toBeGreaterThanOrEqual(0)
        expect(current.centerY).toBeLessThanOrEqual(1)
        expect(current.size).toBeGreaterThanOrEqual(POLAROID_LIMITS.min)
        expect(current.size).toBeLessThanOrEqual(POLAROID_LIMITS.max)
        expect(Math.abs(current.angle)).toBeLessThanOrEqual(180)
      }
    }
  })

  test('one finger only moves, without straightening', () => {
    const moved = moveFrame({ ...frame, angle: 2 }, CANVAS, { ...still, to: { x: 1440, y: 1200 } }, POLAROID_LIMITS)
    expect(moved).toEqual({ centerX: 0.6, centerY: 0.4, size: 0.4, angle: 2 })
    expect(moveFrame(frame, CANVAS, still, POLAROID_LIMITS)).toBe(frame)
  })

  test('it clicks to straight within 4 degrees, at every quarter turn', () => {
    const turned = (angle: number) => moveFrame({ ...frame, angle: 0 }, CANVAS, { ...still, angle }, POLAROID_LIMITS).angle
    expect(turned(3.9)).toBe(0)
    expect(turned(-3.9)).toBeCloseTo(0, 9)
    expect(turned(4.1)).toBeCloseTo(4.1, 9)
    expect(turned(86.1)).toBe(90)
    expect(turned(-93.9)).toBe(-90)
    expect(Math.abs(turned(177))).toBe(180)
    expect(turned(85.9)).toBeCloseTo(85.9, 9)
  })

  test('it grows and turns around its own centre, also if the fingers are far away', () => {
    const from = { x: 2000, y: 2800 }
    const gesture = { from, to: { x: 1760, y: 2500 }, scale: 1.5, angle: 30 }
    const moved = moveFrame(frame, CANVAS, gesture, POLAROID_LIMITS)
    expect(moved.size).toBeCloseTo(0.6, 9)
    expect(moved.angle).toBeCloseTo(40, 9)
    expect(moved.centerX).toBeCloseTo(0.4, 9)
    expect(moved.centerY).toBeCloseTo(0.4, 9)
  })
})

describe('in a collage', () => {
  test('a tapped or moved Polaroid comes to the front, the photos keep their places', () => {
    const start = collage(5)
    const front = bringSlotToFront(start, 1)
    expect(drawOrder(front)).toEqual([0, 2, 3, 4, 1])
    expect(front.slots).toBe(start.slots)
    // It is already in front, so there is nothing to undo.
    expect(bringSlotToFront(front, 1)).toBe(front)
    const moved = movePolaroid(front, 2, { ...still, to: { x: 1300, y: 1500 } })
    expect(drawOrder(moved)).toEqual([0, 3, 4, 1, 2])
  })

  test('the topmost Polaroid is found, also in a turned frame', () => {
    const { arrangement, ...rest } = collage(2)
    if (arrangement.direction !== 'free') throw new Error('Not a Polaroid layout')
    const frames = [frame, { ...frame, angle: 45 }]
    const both = { ...rest, arrangement: { ...arrangement, frames } }
    expect(slotAt(both, middle)).toBe(1)
    expect(slotAt(bringSlotToFront(both, 0), middle)).toBe(0)
    // The corner of the turned one reaches further up.
    expect(slotAt(both, { x: middle.x, y: middle.y - 600 })).toBe(1)
    expect(slotAt(both, { x: 20, y: 20 })).toBe(null)
  })

  test('a photo in a turned frame follows the finger', () => {
    const { arrangement, ...rest } = collage(1)
    if (arrangement.direction !== 'free') throw new Error('Not a Polaroid layout')
    const wide = { id: 'a', width: 3000, height: 1000, centerX: 0.5, centerY: 0.5, zoom: 1 }
    const turned = { ...rest, slots: [wide], arrangement: { ...arrangement, frames: [{ ...frame, angle: 90 }] } }
    const move = (x: number, y: number) =>
      movePhotoInSlot(turned, 0, { from: middle, to: { x: middle.x + x, y: middle.y + y }, scale: 1 }).slots[0]!
    // The long side of the photo points down now.
    expect(move(0, 200).centerX).toBeLessThan(0.5)
    expect(move(200, 0).centerX).toBeCloseTo(0.5, 9)
  })

  test('a collage from before the Polaroids opens with its grid', () => {
    const { arrangement, ...rest } = createCollage('single', { direction: 'rows', bands: [{ size: 1, cells: [1] }] })
    if (arrangement.direction === 'free') throw new Error('Not a grid')
    expect(completeCollage({ ...rest, grid: arrangement })).toEqual({ ...rest, arrangement })
  })
})
