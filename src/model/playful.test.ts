import { describe, expect, test } from 'vitest'
import { GRIDS, layoutsFor } from '../layouts/grids'
import { PLAYFUL_LAYOUTS } from '../layouts/playful'
import { canvasSize, SHAPE_IDS } from './canvas'
import { addPhoto, type Collage, collagePlaces, createCollage, drawOrder, isGrid, isPlayful, moveCollageHandle, movePhotoInSlot, photosOf, setLayout, setShape, setStyle, slotAt } from './collage'
import { boxAround, isInside, type Outline } from './outline'
import { visibleRect } from './placement'
import { type Centre, type Handle, type Playful, playfulHandles, type Slanted, type Wheel } from './playful'
import { seededRandom } from './random.test-helper'

const photo = (id: string) => ({ id, width: 3000, height: 2000 })
const layout = (id: string) => PLAYFUL_LAYOUTS.find((one) => one.id === id)!
const open = (id: string) => createCollage(id, layout(id).arrangement)
const outlines = (collage: Collage) => collagePlaces(collage).map(({ outline }) => outline!)
const playful = (collage: Collage) => collage.arrangement as Playful

/** The smallest distance between two outlines, or `limit` if it is larger than that. Plain loops, because this runs often. */
function distanceBetween(a: Outline, b: Outline, limit: number): number {
  const [one, other] = [boxAround(a)!, boxAround(b)!]
  const apart = Math.max(
    one.x - other.x - other.width,
    other.x - one.x - one.width,
    one.y - other.y - other.height,
    other.y - one.y - one.height,
  )
  if (apart >= limit) return limit
  let nearest = limit ** 2
  for (const [points, lines] of [[a, b], [b, a]] as const) {
    for (const line of lines) {
      for (let index = 0; index < line.length; index++) {
        const from = line[index]!
        const to = line[(index + 1) % line.length]!
        const x = to.x - from.x
        const y = to.y - from.y
        const square = x * x + y * y
        for (const others of points) {
          for (const point of others) {
            const px = point.x - from.x
            const py = point.y - from.y
            const share = square > 0 ? Math.min(Math.max((px * x + py * y) / square, 0), 1) : 0
            const dx = px - x * share
            const dy = py - y * share
            const found = dx * dx + dy * dy
            if (found < nearest) nearest = found
          }
        }
      }
    }
  }
  return Math.sqrt(nearest)
}

/** Every handle somewhere, also far outside of what is allowed. */
function shuffled(collage: Collage, random: (min: number, max: number) => number): Collage {
  const canvas = canvasSize(collage.shape)
  const count = playfulHandles(playful(collage), collage.style, canvas, 100).length
  for (let round = 0; round < count * 2; round++) {
    const { handle } = playfulHandles(playful(collage), collage.style, canvas, 100)[round % count]!
    const to = { x: random(-0.2, 1.2) * canvas.width, y: random(-0.2, 1.2) * canvas.height }
    collage = moveCollageHandle(collage, handle, to, 100)
  }
  return collage
}

test('the layouts of the specification, between the grids and the Polaroids', () => {
  const ids = (photos: number) => layoutsFor(photos).filter(({ arrangement }) => isPlayful(arrangement)).map(({ id }) => id)
  const centres = (photos: number) => ['diamond', 'circle', 'heart'].map((shape) => `centre-${shape}-${photos}`)
  expect(ids(1)).toEqual([])
  expect(ids(2)).toEqual([...centres(2), 'slanted-2'])
  expect(ids(3)).toEqual([...centres(3), 'slanted-3', 'wheel-3'])
  expect(ids(4)).toEqual(['slanted-4', 'wheel-4'])
  expect(ids(5)).toEqual([...centres(5), 'slanted-5', 'wheel-5'])
  expect(ids(6)).toEqual(['slanted-6', 'wheel-6'])
  expect(ids(7)).toEqual([...centres(7), 'slanted-7', 'wheel-7'])
  expect(ids(8)).toEqual(['slanted-8'])
  expect(ids(9)).toEqual([...centres(9), 'slanted-9'])
  for (let photos = 1; photos <= 9; photos++) {
    const kinds = layoutsFor(photos).map(({ arrangement }) => (isGrid(arrangement) ? 0 : isPlayful(arrangement) ? 1 : 2))
    expect(kinds).toEqual([...kinds].sort())
  }
  for (const { id, photos } of PLAYFUL_LAYOUTS) expect(open(id).slots, id).toHaveLength(photos)
})

describe.each(SHAPE_IDS)('shape %s', (shape) => {
  const canvas = canvasSize(shape)
  const shortSide = Math.min(canvas.width, canvas.height)
  const random = seededRandom(SHAPE_IDS.indexOf(shape) + 1)

  test.each(PLAYFUL_LAYOUTS.map(({ id }) => id))('%s: no overlap, no hole, and the chosen distances', (id) => {
    for (let round = 0; round < 12; round++) {
      const [gap, edge] = [round % 3 ? random(0.004, 0.06) : 0, round % 4 ? random(0, 0.06) : 0]
      const start = setStyle(setShape(open(id), shape), { gap, edge })
      const collage = round === 0 ? start : shuffled(start, random)
      const places = outlines(collage)
      const order = drawOrder(collage)
      const space = edge * shortSide
      // The box around everything that is left of the canvas without the border
      const box = boxAround(places.flat())!
      expect(box.x).toBeGreaterThan(space - 0.01)
      expect(box.y).toBeGreaterThan(space - 0.01)
      expect(box.x + box.width).toBeLessThan(canvas.width - space + 0.01)
      expect(box.y + box.height).toBeLessThan(canvas.height - space + 0.01)

      for (let point = 0; point < 150; point++) {
        const at = { x: random(space, canvas.width - space), y: random(space, canvas.height - space) }
        const inside = order.filter((slot) => isInside(places[slot]!, at))
        if (gap > 0) expect(inside.length, `${id} ${JSON.stringify(at)}`).toBeLessThanOrEqual(1)
        else expect(inside.length, `${id} ${JSON.stringify(at)}`).toBeGreaterThanOrEqual(1)
        // It works out all places again each time, so a few points have to do.
        if (point < 15) expect(slotAt(collage, at)).toBe(inside.at(-1) ?? null)
      }
      if (gap === 0) continue
      const wanted = gap * shortSide
      // Each place has at least one neighbour at exactly this distance, and none is closer.
      places.forEach((place, index) => {
        if (place.length === 0) return
        const nearest = Math.min(
          ...places.flatMap((other, one) => (one === index || other.length === 0 ? [] : [distanceBetween(place, other, wanted + 3)])),
        )
        expect(nearest, `${id}, place ${index}`).toBeGreaterThan(wanted - 0.6)
        // A heart can be so close to the border that a cell is only left where nothing is next to it.
        expect(nearest, `${id}, place ${index}`).toBeLessThan(wanted + 2)
      })
    }
  })

  test.each(PLAYFUL_LAYOUTS.map(({ id }) => id))('%s: round corners only take something away, and photos fill their box', (id) => {
    for (let round = 0; round < 6; round++) {
      let collage = shuffled(setStyle(setShape(open(id), shape), { gap: random(0, 0.06), edge: random(0, 0.06) }), random)
      const sharp = collagePlaces(collage)
      collage = setStyle(collage, { corners: random(0.01, 0.1) })
      const curved = collagePlaces(collage)
      const { arrangement } = collage
      curved.forEach((place, slot) => {
        const isCurve = arrangement.direction === 'centre' && arrangement.shape !== 'diamond'
        if (slot === 0 && isCurve) expect(place).toEqual(sharp[slot])
        for (const { x, y } of place.outline!.flat()) {
          expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true)
          expect(x).toBeGreaterThan(place.frame.x - 0.01)
          expect(x).toBeLessThan(place.frame.x + place.frame.width + 0.01)
          expect(y).toBeGreaterThan(place.frame.y - 0.01)
          expect(y).toBeLessThan(place.frame.y + place.frame.height + 0.01)
        }
        // Cells next to a round diamond win a little at its tips.
        if (arrangement.direction !== 'centre' || slot === 0) {
          for (let point = 0; point < 60; point++) {
            const at = {
              x: place.frame.x + random(0, 1) * place.frame.width,
              y: place.frame.y + random(0, 1) * place.frame.height,
            }
            if (isInside(place.outline!, at)) expect(isInside(sharp[slot]!.outline!, at)).toBe(true)
          }
        }
        const placed = addPhoto(collage, photo('a'), slot).slots[slot]!
        const visible = visibleRect(placed, place.photo)
        const scale = place.photo.width / (visible.width * 3000)
        expect(place.photo.height / (visible.height * 2000) / scale).toBeCloseTo(1, 6)
      })
    }
  })
})

test('a diamond keeps the proportions of the canvas, and at its largest 5 photos give four triangles', () => {
  const handle: Handle = { kind: 'size' }
  for (const shape of SHAPE_IDS) {
    for (const edge of [0, 0.02, 0.06]) {
      const canvas = canvasSize(shape)
      const collage = setStyle(setShape(open('centre-diamond-5'), shape), { edge })
      const [start] = collagePlaces(collage)
      expect(start!.frame.width / canvas.width).toBeCloseTo(0.62, 9)
      expect(start!.frame.height / canvas.height).toBeCloseTo(0.62, 9)
      const [smallest] = collagePlaces(moveCollageHandle(collage, handle, { x: 0, y: 0 }, 0))
      expect(smallest!.frame.width / canvas.width).toBeCloseTo(0.3, 9)
      const [largest, ...triangles] = collagePlaces(moveCollageHandle(collage, handle, { x: 2 * canvas.width, y: 0 }, 0))
      const space = edge * Math.min(canvas.width, canvas.height)
      expect(largest!.frame.width).toBeCloseTo(canvas.width - 2 * space, 6)
      expect(largest!.frame.height).toBeCloseTo(canvas.height - 2 * space, 6)
      for (const { outline } of triangles) expect(outline!.map((line) => line.length)).toEqual([3])
    }
  }
})

test.each(['circle', 'heart'])('a %s is measured by the short side and never covers the border', (kind) => {
  for (const shape of SHAPE_IDS) {
    const canvas = canvasSize(shape)
    const shortSide = Math.min(canvas.width, canvas.height)
    const collage = setShape(open(`centre-${kind}-5`), shape)
    const width = (one: Collage) => collagePlaces(one)[0]!.frame.width / shortSide
    expect(width(collage)).toBeCloseTo(0.53, 2)
    const size: Handle = { kind: 'size' }
    expect(width(moveCollageHandle(collage, size, { x: 0, y: 0 }, 0))).toBeCloseTo(0.26, 2)
    const largest = moveCollageHandle(collage, size, { x: 2 * canvas.width, y: 0 }, 0)
    expect(width(largest)).toBeCloseTo(0.93, 2)
    const { frame } = collagePlaces(setStyle(largest, { edge: 0.06 }))[0]!
    expect(frame.width).toBeLessThan(canvas.width - 0.12 * shortSide + 1e-6)
    expect(frame.height).toBeLessThan(canvas.height - 0.12 * shortSide + 1e-6)
    // The wish of the user comes back with a thinner border.
    expect(width(setStyle(setStyle(largest, { edge: 0.06 }), { edge: 0.02 }))).toBeCloseTo(0.93, 2)
  }
})

test('lines start tilted, and their ends stay 10 percent apart', () => {
  const nine = open('slanted-9').arrangement as Slanted
  const third = 1 / 3
  const expected = [third + 0.09, third - 0.09, third + 0.09]
  nine.rows.forEach((lines, row) => expect(lines[0]!.top).toBeCloseTo(expected[row]!, 9))
  nine.rows.forEach((lines) => expect(lines[0]!.top + lines[0]!.bottom).toBeCloseTo(2 * third, 9))

  const random = seededRandom(5)
  for (const { id } of PLAYFUL_LAYOUTS.filter(({ arrangement }) => arrangement.direction === 'slanted')) {
    const { rows } = shuffled(open(id), random).arrangement as Slanted
    for (const lines of rows) {
      for (const end of ['top', 'bottom'] as const) {
        const ends = [0, ...lines.map((line) => line[end]), 1]
        ends.slice(1).forEach((place, index) => expect(place - ends[index]!).toBeGreaterThan(0.1 - 1e-9))
      }
    }
  }
})

test('one end of a line moves on its own, and its handle stays under the finger', () => {
  const collage = open('slanted-4')
  const canvas = canvasSize(collage.shape)
  const at = (one: Collage) => playfulHandles(playful(one), one.style, canvas, 120)
  const before = at(collage)[2]!
  const moved = moveCollageHandle(collage, before.handle, { x: before.at.x + 90, y: 0 }, 120)
  expect(at(moved)[2]!.at.x).toBeCloseTo(before.at.x + 90, 6)
  const [old, now] = [collage, moved].map((one) => (one.arrangement as Slanted).rows[0]!)
  expect(now![1]!.bottom).toBe(old![1]!.bottom)
  expect([now![0], now![2]]).toEqual([old![0], old![2]])
})

test('the point of a wheel stays near the middle, and the slices follow clockwise', () => {
  const handle: Handle = { kind: 'point' }
  for (const [x, y, wantedX, wantedY] of [[-1, -1, 0.28, 0.28], [2, 2, 0.72, 0.72]] as const) {
    const collage = open('wheel-5')
    const canvas = canvasSize(collage.shape)
    const { arrangement } = moveCollageHandle(collage, handle, { x: x * canvas.width, y: y * canvas.height }, 0)
    expect(arrangement as Wheel).toMatchObject({ x: wantedX, y: wantedY })
  }
  for (const { id, photos } of PLAYFUL_LAYOUTS.filter(({ arrangement }) => arrangement.direction === 'wheel')) {
    const collage = setStyle(open(id), { gap: 0, edge: 0 })
    const canvas = canvasSize(collage.shape)
    for (let slice = 0; slice < photos; slice++) {
      // In the middle of each slice, seen from the middle of the canvas
      const turn = (2 * Math.PI * (slice + (photos % 2 ? 0.5 : 1))) / photos
      const far = 0.35 * canvas.width
      const point = { x: canvas.width / 2 + Math.sin(turn) * far, y: canvas.height / 2 - Math.cos(turn) * far }
      expect(slotAt(collage, point), `${id}, slice ${slice}`).toBe(slice)
    }
  }
})

test('the shape in the middle lies on top and gets the first photo', () => {
  const collage = open('centre-heart-5')
  const canvas = canvasSize(collage.shape)
  expect(slotAt(collage, { x: canvas.width / 2, y: canvas.height / 2 })).toBe(0)
  expect(drawOrder(collage)).toEqual([1, 2, 3, 4, 0])
  expect([0.1, 0.9].flatMap((y) => [0.1, 0.9].map((x) => slotAt(collage, { x: x * canvas.width, y: y * canvas.height })))).toEqual([1, 2, 3, 4])
})

test('photos survive every change between all kinds of layouts', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
  let collage = ids.reduce((all, id, slot) => addPhoto(all, photo(id), slot), open('wheel-7'))
  const all = [1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap(layoutsFor)
  const random = seededRandom(3)
  for (let round = 0; round < 300; round++) {
    const next = all[Math.floor(random(0, all.length))]!
    collage = setLayout(collage, next.id, next.arrangement)
    expect([...photosOf(collage), ...collage.tray].map(({ id }) => id)).toEqual(ids)
  }
})

test('a photo moves and zooms in a place with an outline, and handles do nothing to other layouts', () => {
  const collage = addPhoto(open('centre-diamond-5'), photo('a'), 0)
  const moved = movePhotoInSlot(collage, 0, { from: { x: 1200, y: 1500 }, to: { x: 1100, y: 1500 }, scale: 2 })
  expect(moved.slots[0]!.zoom).toBe(2)
  expect(moved.slots[0]!.centerX).toBeGreaterThan(0.5)
  const grid = createCollage(GRIDS[5]!.id, GRIDS[5]!.arrangement)
  expect(moveCollageHandle(grid, { kind: 'size' }, { x: 0, y: 0 }, 0)).toBe(grid)
  const same = { x: 1200 + 0.31 * 2400, y: 1500 }
  expect((moveCollageHandle(collage, { kind: 'size' }, same, 0).arrangement as Centre).size).toBeCloseTo(0.62, 9)
  expect(moveCollageHandle(collage, { kind: 'size' }, same, 0)).toBe(collage)
})
