import { expect, test } from 'vitest'
import { STICKERS, stickerUrl } from '../stickers/library'
import { canvasSize, SHAPE_IDS } from './canvas'
import {
  addStickerTo,
  bringStickerToFront,
  type Collage,
  completeCollage,
  copyStickerIn,
  createCollage,
  isEmpty,
  moveStickerIn,
  pictureIds,
  removeSticker,
  setLayout,
  setShape,
  stickerAt,
  stickerPlaces,
} from './collage'
import { latestImported, latestUsed, recentSticker, STICKER_LIMITS, type StickerPicture } from './stickers'

const random = (min: number, max: number) => min + Math.random() * (max - min)
const GRID = { direction: 'rows' as const, bands: [{ size: 1, cells: [1] }] }
const empty = createCollage('single', GRID)
const heart: StickerPicture = { kind: 'library', name: 'red-heart' }
const cutOut: StickerPicture = { kind: 'own', id: 'photo-1', width: 1000, height: 500 }
const middle = { x: 1200, y: 1500 }
const still = { from: middle, to: middle, scale: 1, angle: null }
const order = (collage: Collage) => collage.stickers.map(({ id }) => id)
const two = addStickerTo(addStickerTo(empty, 'a', heart), 'b', cutOut)

test('there are 100 stickers in five groups, each one only once and with a file', () => {
  const names = Object.values(STICKERS).flat()
  expect(Object.values(STICKERS).map((group) => group.length)).toEqual([20, 20, 20, 20, 20])
  expect(new Set(names).size).toBe(100)
  for (const name of names) expect(stickerUrl(name)).toContain(name)
})

test('a new sticker lies in the middle, the next one a little beside it', () => {
  const [a, b] = stickerPlaces(two)
  expect(a!.frame).toEqual({ x: 936, y: 1236, width: 528, height: 528 })
  // A cut-out keeps its proportions.
  expect(b!.frame.width / b!.frame.height).toBeCloseTo(2, 9)
  expect(two.stickers[1]!.centerX).toBeCloseTo(0.55, 9)
})

test('a sticker never gets lost outside the canvas, whatever the fingers do', () => {
  for (let round = 0; round < 200; round++) {
    let current = setShape(two, SHAPE_IDS[round % SHAPE_IDS.length]!)
    for (let step = 0; step < 20; step++) {
      const point = () => ({ x: random(-4000, 7000), y: random(-4000, 7000) })
      const angle = Math.random() < 0.3 ? null : random(-180, 180)
      const id = Math.random() < 0.5 ? 'a' : 'b'
      current = moveStickerIn(current, id, { from: point(), to: point(), scale: random(0, 6), angle })
      expect(current.stickers).toHaveLength(2)
      for (const { centerX, centerY, size } of current.stickers) {
        expect(Math.min(centerX, centerY)).toBeGreaterThanOrEqual(0)
        expect(Math.max(centerX, centerY)).toBeLessThanOrEqual(1)
        expect(size).toBeGreaterThanOrEqual(STICKER_LIMITS.min)
        expect(size).toBeLessThanOrEqual(STICKER_LIMITS.max)
      }
    }
  }
})

test('tapping or moving brings a covered sticker to the front', () => {
  const front = bringStickerToFront(two, 'a')
  expect(order(front)).toEqual(['b', 'a'])
  // It is already in front, so there is nothing to undo.
  expect(bringStickerToFront(front, 'a')).toBe(front)
  const moved = moveStickerIn(two, 'a', { ...still, to: { x: 1300, y: 1500 } })
  expect(order(moved)).toEqual(['b', 'a'])
  expect(moved.stickers[1]!.picture).toBe(heart)
  expect(moveStickerIn(two, 'nothing', still)).toBe(two)
})

test('the topmost sticker is found, and a small one can be touched beside it', () => {
  expect(stickerAt(two, { x: 1300, y: 1600 }, 0, 'sticker')).toBe('b')
  expect(stickerAt(two, { x: 960, y: 1260 }, 0, 'sticker')).toBe('a')
  expect(stickerAt(two, { x: 20, y: 20 }, 0, 'sticker')).toBe(null)
  const small = moveStickerIn(addStickerTo(empty, 'a', heart), 'a', { ...still, scale: 0.01 })
  const canvas = canvasSize('4:5')
  const beside = { x: canvas.width / 2 + 140, y: canvas.height / 2 }
  expect(stickerAt(small, beside, 0, 'sticker')).toBe(null)
  expect(stickerAt(small, beside, 157, 'sticker')).toBe('a')
})

test('stickers stay when the layout or the shape changes, and can be removed', () => {
  const changed = setShape(setLayout(two, 'other', { ...GRID, direction: 'columns' }), '1:1')
  expect(changed.stickers).toBe(two.stickers)
  expect(order(removeSticker(two, 'a'))).toEqual(['b'])
  expect(removeSticker(two, 'nothing')).toBe(two)
})

test('a collage with only a sticker is worth keeping', () => {
  expect(isEmpty(empty)).toBe(true)
  expect(isEmpty(two)).toBe(false)
})

test('the pictures of cut-outs are kept, and older collages have no stickers', () => {
  expect(pictureIds(two)).toEqual(['photo-1'])
  const { stickers: _, ...old } = two
  expect(pictureIds(old)).toEqual([])
  expect(completeCollage(old).stickers).toEqual([])
})

test('the 20 latest imported stickers are kept, the newest first', () => {
  const all = Array.from({ length: 25 }, (_, index) => ({ id: `${index}`, width: 1, height: 1, importedAt: index }))
  expect(latestImported(all).map(({ id }) => id)).toEqual(Array.from({ length: 20 }, (_, index) => `${24 - index}`))
})

test('a used sticker has one key for each picture, and the 20 last used are kept', () => {
  const heart = { kind: 'library', name: 'red-heart' } as const
  expect(recentSticker(heart, 1).key).toBe(recentSticker(heart, 2).key)
  const own = { kind: 'own', id: 'red-heart', width: 1, height: 1 } as const
  expect(recentSticker(own, 1).key).not.toBe(recentSticker(heart, 1).key)
  const all = Array.from({ length: 25 }, (_, index) => recentSticker({ ...own, id: `${index}` }, index))
  expect(latestUsed(all).map(({ usedAt }) => usedAt)).toEqual(Array.from({ length: 20 }, (_, index) => 24 - index))
})

test('a dropped sticker lies where it was dropped', () => {
  const [sticker] = addStickerTo(createCollage('x', { direction: 'free', frames: [], order: [] }), 's', { kind: 'library', name: 'star' }, { x: 0.1, y: 0.9 }).stickers
  expect(sticker).toMatchObject({ centerX: 0.1, centerY: 0.9 })
})

const copyOf = (collage: Collage, id: string, copyId: string) => {
  const copied = copyStickerIn(collage, id, copyId)
  return { copied, place: stickerPlaces(copied).at(-1)!, sticker: copied.stickers.at(-1)! }
}

test('a copy has the same look and lies at the front, right next to the first one', () => {
  const turned = moveStickerIn(two, 'a', { ...still, to: { x: 700, y: 1000 }, scale: 0.7, angle: 20 })
  const first = turned.stickers.find(({ id }) => id === 'a')!
  const { copied, sticker } = copyOf(turned, 'a', 'copy')
  expect(sticker).toEqual({ ...first, id: 'copy', centerX: sticker.centerX })
  // More space is on the right.
  expect(sticker.centerX).toBeGreaterThan(first.centerX)
  expect(order(copied).slice(0, 2)).toEqual(order(turned))
  expect(copyStickerIn(turned, 'unknown', 'copy')).toBe(turned)

  const right = moveStickerIn(turned, 'a', { ...still, to: { x: 2100, y: 1500 } })
  expect(copyOf(right, 'a', 'copy').sticker.centerX).toBeLessThan(
    right.stickers.find(({ id }) => id === 'a')!.centerX,
  )
})

test('copies of copies never cover each other and stay on the canvas', () => {
  let collage = moveStickerIn(addStickerTo(empty, '0', heart), '0', { ...still, scale: 0.6 })
  for (let copy = 1; copy < 12; copy++) collage = copyStickerIn(collage, String(copy - 1), String(copy))
  const places = stickerPlaces(collage)
  for (const [index, { frame }] of places.entries()) {
    expect(frame.x).toBeGreaterThanOrEqual(0)
    expect(frame.y).toBeGreaterThanOrEqual(0)
    expect(frame.x + frame.width).toBeLessThanOrEqual(2400)
    expect(frame.y + frame.height).toBeLessThanOrEqual(3000)
    for (const { frame: other } of places.slice(index + 1)) {
      const apart = Math.max(Math.abs(frame.x - other.x), Math.abs(frame.y - other.y))
      expect(apart).toBeGreaterThan(frame.width)
    }
  }
})

test('a wide one is copied below, and the centre of a copy is always on the canvas', () => {
  const wide = moveStickerIn(addStickerTo(empty, 'a', cutOut), 'a', { ...still, to: { x: 1200, y: 1000 }, scale: 1.8 })
  const { sticker, place } = copyOf(wide, 'a', 'copy')
  expect(sticker.centerX).toBe(wide.stickers[0]!.centerX)
  expect(place.frame.y).toBeGreaterThan(stickerPlaces(wide)[0]!.frame.y + place.frame.height)

  for (let round = 0; round < 300; round++) {
    const shaped = setShape(two, SHAPE_IDS[round % SHAPE_IDS.length]!)
    const to = { x: random(0, 2400), y: random(0, 3000) }
    const moved = moveStickerIn(shaped, 'b', { from: middle, to, scale: random(0.1, 4), angle: random(-180, 180) })
    let current = moved
    for (let copy = 0; copy < 3; copy++) {
      const before = current.stickers
      current = copyStickerIn(current, before.at(-1)!.id, `copy-${copy}`)
      const { centerX, centerY } = current.stickers.at(-1)!
      expect(Math.min(centerX, centerY)).toBeGreaterThanOrEqual(0)
      expect(Math.max(centerX, centerY)).toBeLessThanOrEqual(1)
      const original = before.at(-1)!
      expect(Math.hypot(centerX - original.centerX, centerY - original.centerY)).toBeGreaterThan(0.01)
    }
  }
})
