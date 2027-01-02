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

test('a copy has the same look and lies at the front, a little to the bottom right', () => {
  const turned = moveStickerIn(two, 'a', { ...still, to: { x: 700, y: 1000 }, scale: 0.7, angle: 20 })
  const first = turned.stickers.find(({ id }) => id === 'a')!
  const copied = copyStickerIn(turned, 'a', 'copy')
  const { centerX, centerY, ...rest } = copied.stickers.at(-1)!
  expect(first).toMatchObject({ ...rest, id: 'a' })
  expect([centerX - first.centerX, centerY - first.centerY]).toEqual([expect.closeTo(0.05, 9), expect.closeTo(0.05, 9)])
  expect(order(copied)).toEqual([...order(turned), 'copy'])
  expect(copyStickerIn(turned, 'unknown', 'copy')).toBe(turned)
})

test('copying has the same places as adding the same sticker again', () => {
  let added = addStickerTo(empty, '0', heart)
  let copied = added
  for (let next = 1; next < 6; next++) {
    added = addStickerTo(added, String(next), heart)
    // Always the first one, or always the last one: both find the next free place.
    copied = copyStickerIn(copied, next % 2 ? '0' : String(next - 1), String(next))
  }
  for (const [index, { frame }] of stickerPlaces(added).entries()) {
    expect(stickerPlaces(copied)[index]!.frame.x).toBeCloseTo(frame.x, 6)
    expect(stickerPlaces(copied)[index]!.frame.y).toBeCloseTo(frame.y, 6)
  }
})

test('copies stay on the canvas and never lie exactly on each other', () => {
  for (let round = 0; round < 200; round++) {
    let current = moveStickerIn(two, 'b', { ...still, to: { x: random(0, 2400), y: random(0, 3000) } })
    for (let copy = 0; copy < 6; copy++) {
      const { centerX: x, centerY: y } = current.stickers.at(-1)!
      current = copyStickerIn(current, current.stickers.at(-1)!.id, `copy-${copy}`)
      const { centerX, centerY } = current.stickers.at(-1)!
      expect(Math.min(centerX, centerY)).toBeGreaterThanOrEqual(0)
      expect(Math.max(centerX, centerY)).toBeLessThanOrEqual(1)
      expect(Math.hypot(centerX - x, centerY - y)).toBeGreaterThan(0.05)
    }
  }
})
