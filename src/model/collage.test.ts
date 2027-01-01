import { expect, test } from 'vitest'
import { GRIDS } from '../layouts/grids'
import {
  addPhoto,
  type Collage,
  completeCollage,
  cornerRadius,
  createCollage,
  movePhotoInSlot,
  photosOf,
  pictureIds,
  placeWaitingPhoto,
  removePhoto,
  replacePhoto,
  setLayout,
  setShape,
  setStyle,
  slotsToFill,
  swapPhotos,
  withoutCopies,
} from './collage'

const photo = (id: string) => ({ id, width: 3000, height: 2000 })
const grid = (id: string) => GRIDS.find((layout) => layout.id === id)!.arrangement
const withLayout = (collage: Collage, id: string) => setLayout(collage, id, grid(id))
const ids = (collage: Collage) => collage.slots.map((slot) => slot?.id ?? null)
const trayIds = (collage: Collage) => collage.tray.map(({ id }) => id)

const empty = createCollage('rows-2-3', grid('rows-2-3'))
const full = ['a', 'b', 'c', 'd', 'e'].reduce((collage, id, slot) => addPhoto(collage, photo(id), slot), empty)

test('a new collage is 4:5, white, with lines of 2 percent', () => {
  expect(empty).toMatchObject({ shape: '4:5', style: { gap: 0.02, edge: 0.02, color: '#ffffff' } })
  expect(ids(empty)).toEqual([null, null, null, null, null])
})

test('photos move along in order, extra photos wait in the tray and come back', () => {
  const small = withLayout(full, 'rows-1-2')
  expect(ids(small)).toEqual(['a', 'b', 'c'])
  expect(trayIds(small)).toEqual(['d', 'e'])
  const large = withLayout(small, 'rows-3-3')
  expect(ids(large)).toEqual(['a', 'b', 'c', 'd', 'e', null])
  expect(large.tray).toEqual([])
})

test('no photo is ever lost when the layout changes', () => {
  let collage = full
  for (const layout of [...GRIDS, ...[...GRIDS].reverse()]) {
    collage = setLayout(collage, layout.id, layout.arrangement)
    expect([...photosOf(collage), ...collage.tray].map(({ id }) => id)).toEqual(['a', 'b', 'c', 'd', 'e'])
  }
})

test('a new photo uses its slot, else the first empty one, else the tray', () => {
  const one = addPhoto(empty, photo('a'), 3)
  expect(ids(one)).toEqual([null, null, null, 'a', null])
  expect(ids(addPhoto(one, photo('b'), 3))).toEqual(['b', null, null, 'a', null])
  expect(trayIds(addPhoto(full, photo('f'), 2))).toEqual(['f'])
})

test('replace finds the photo also after it moved', () => {
  const swapped = swapPhotos(full, 0, 4)
  expect(ids(replacePhoto(swapped, 'a', photo('new')))).toEqual(['e', 'b', 'c', 'd', 'new'])
  expect(trayIds(replacePhoto(full, 'gone', photo('new')))).toEqual(['new'])
})

test('remove keeps the slot, swap exchanges photos and also empty slots', () => {
  const removed = removePhoto(full, 1)
  expect(ids(removed)).toEqual(['a', null, 'c', 'd', 'e'])
  expect(ids(swapPhotos(removed, 0, 1))).toEqual([null, 'a', 'c', 'd', 'e'])
  expect(ids(full)).toEqual(['a', 'b', 'c', 'd', 'e'])
})

test('a waiting photo swaps with a photo or fills an empty slot', () => {
  const small = withLayout(full, 'rows-1-2')
  const swapped = placeWaitingPhoto(small, 'd', 1)
  expect(ids(swapped)).toEqual(['a', 'd', 'c'])
  expect(trayIds(swapped)).toEqual(['b', 'e'])
  const filled = placeWaitingPhoto(removePhoto(small, 0), 'e', 0)
  expect(ids(filled)).toEqual(['e', 'b', 'c'])
  expect(trayIds(filled)).toEqual(['d'])
  expect(placeWaitingPhoto(small, 'gone', 0)).toBe(small)
  expect(placeWaitingPhoto(small, 'd', 9)).toBe(small)
})

test('the style changes alone, and round corners fit into small slots', () => {
  const round = setStyle(full, { corners: 0.1, color: '#1f1d19' })
  expect(round.style).toEqual({ ...full.style, corners: 0.1, color: '#1f1d19' })
  expect(round.slots).toBe(full.slots)
  // 10 percent of the short side, which is 2400 in a 4:5 collage
  expect(cornerRadius(round, { width: 900, height: 1000 })).toBe(240)
  expect(cornerRadius(round, { width: 360, height: 1000 })).toBe(180)
  expect(setStyle(round, { corners: 0.1 })).toBe(round)
})

test('a collage from before corners and patterns existed opens without them', () => {
  const { corners: _, ...oldStyle } = full.style
  const old = { ...full, style: { ...oldStyle, color: '#b93a58' } } as Collage
  expect(completeCollage(old).style).toEqual({
    gap: 0.02,
    edge: 0.02,
    corners: 0,
    color: '#b93a58',
    pattern: null,
    photo: null,
  })
})

test('changes that change nothing return the same collage', () => {
  expect(setShape(full, '4:5')).toBe(full)
  expect(withLayout(full, 'rows-2-3')).toBe(full)
  expect(swapPhotos(full, 2, 2)).toBe(full)
  expect(removePhoto(empty, 0)).toBe(empty)
  const point = { x: 300, y: 300 }
  expect(movePhotoInSlot(full, 0, { from: point, to: point, scale: 1 })).toBe(full)
})

test('several photos go into the tapped slot first, then into the other empty ones in order', () => {
  const two = addPhoto(empty, photo('x'), 1)
  expect(slotsToFill(two, 3)).toEqual([3, 0, 2, 4])
})

test('a collage from version 1 opens exactly as it was saved', () => {
  const placed = { id: 'a', width: 3000, height: 2000, centerX: 0.4, centerY: 0.5, zoom: 1.5 }
  const frame = { centerX: 0.3, centerY: 0.3, size: 0.55, angle: -7 }
  const saved: Collage = {
    shape: '3:2',
    layoutId: 'polaroids-2',
    arrangement: { direction: 'free', frames: [frame, { ...frame, centerX: 0.7, angle: 6 }], order: [1, 0] },
    style: { gap: 0.03, edge: 0, corners: 0.05, color: '#123456', pattern: null, photo: null },
    slots: [placed, null],
    tray: [{ ...placed, id: 'b' }],
    stickers: [
      { id: 's', picture: { kind: 'library', name: 'balloon' }, centerX: 0.5, centerY: 0.5, size: 0.22, angle: 0 },
      { id: 't', picture: { kind: 'own', id: 'c', width: 600, height: 300 }, centerX: 0.2, centerY: 0.5, size: 0.5, angle: 30 },
    ],
  }
  expect(completeCollage(JSON.parse(JSON.stringify(saved)))).toEqual(saved)
})

test('copies of photos that were saved inside a collage are left out', () => {
  const copies = { full: new ArrayBuffer(8), screen: new ArrayBuffer(8), small: new ArrayBuffer(8) }
  const bloated = {
    ...full,
    slots: full.slots.map((photo) => photo && { ...photo, ...copies }),
    tray: full.slots.slice(0, 1).map((photo) => ({ ...photo!, ...copies })),
  }
  expect(withoutCopies(bloated)).toEqual({ ...full, tray: [full.slots[0]] })
})

test('the background is a colour with a pattern, or a photo', () => {
  const dots = setStyle(full, { pattern: 'dots' })
  expect(setStyle(dots, { color: '#b93a58' }).style).toMatchObject({ pattern: 'dots', color: '#b93a58' })
  const withPhoto = setStyle(dots, { photo: photo('behind') })
  expect(withPhoto.style).toMatchObject({ pattern: null, photo: { id: 'behind' } })
  expect(setStyle(withPhoto, { gap: 0 }).style.photo).not.toBe(null)
  // Also the colour that was there before
  expect(setStyle(withPhoto, { color: dots.style.color }).style).toMatchObject({ pattern: null, photo: null })
  expect(setStyle(withPhoto, { pattern: null }).style.photo).toBe(null)
  expect(setStyle(withPhoto, { pattern: 'stars' }).style).toMatchObject({ pattern: 'stars', photo: null })
  expect(pictureIds(withPhoto)).toContain('behind')
  expect(photosOf(withPhoto)).toHaveLength(5)
})
