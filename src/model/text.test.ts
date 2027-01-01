import { expect, test } from 'vitest'
import { canvasSize, SHAPE_IDS } from './canvas'
import { bringStickerToFront, createCollage, isEmpty, moveStickerIn, pictureIds, putTextOn, stickerAt, addStickerTo } from './collage'
import { createText, type TextSticker } from './stickers'
import { cleanText, drawText, labelColor, START_TEXT, startSize, type TextContent, textSize } from './text'

const content = (text: string, width = 5, change: Partial<TextContent> = {}): TextContent => ({
  ...START_TEXT,
  kind: 'text',
  text,
  width,
  ascent: 1,
  descent: 0.25,
  ...change,
})
const empty = createCollage('x', { direction: 'rows', bands: [{ size: 1, cells: [1] }] })
const canvas = canvasSize(empty.shape)
const textOf = (text: string): TextSticker => createText([], 't', content(text), canvas)

test('only the space around a text is removed', () => {
  expect(cleanText('\n  \n  Hi  there\n\nyou \n ')).toBe('  Hi  there\n\nyou')
  expect(cleanText(' \n ')).toBe('')
})

test('a new text always fits on the canvas', () => {
  for (const shape of SHAPE_IDS) {
    const canvas = canvasSize(shape)
    for (const text of [content('Hi', 1), content('long', 60), content('a\n'.repeat(40) + 'a', 1)]) {
      const { width, height } = textSize(text, startSize(text, canvas), canvas)
      expect(width).toBeLessThanOrEqual(canvas.width * 0.9 + 0.001)
      expect(height).toBeLessThanOrEqual(canvas.height * 0.9 + 0.001)
    }
  }
})

test('an empty text never stays in a collage', () => {
  expect(putTextOn(empty, textOf(''))).toBe(empty)
  const one = putTextOn(empty, textOf('Hi'))
  expect(isEmpty(one)).toBe(false)
  expect(pictureIds(one)).toEqual([])
  expect(putTextOn(one, textOf('Hi'))).toBe(one)
  expect(putTextOn(one, textOf('')).stickers).toEqual([])
})

test('texts and stickers share one order, but each mode finds only its own', () => {
  const both = putTextOn(addStickerTo(empty, 's', { kind: 'library', name: 'star' }), textOf('Hi'))
  const middle = { x: canvas.width / 2, y: canvas.height / 2 }
  expect(stickerAt(both, middle, 1, 'text')).toBe('t')
  expect(stickerAt(both, middle, 1, 'sticker')).toBe('s')
  expect(bringStickerToFront(both, 's').stickers.map(({ id }) => id)).toEqual(['t', 's'])
  const larger = moveStickerIn(both, 't', { from: middle, to: middle, scale: 2, angle: 30 })
  expect(larger.stickers[1]).toMatchObject({ angle: 30, size: textOf('Hi').size * 2 })
})

test('the writing direction is found for each line', () => {
  const frame = { x: 0, y: 0, width: 100, height: 100 }
  const directions = (text: string) => drawText(content(text), frame).lines.map(({ direction }) => direction)
  expect(directions('Happy\nسالگرہ مبارک\n2027')).toEqual(['ltr', 'rtl', 'ltr'])
  expect(directions('2027 سالگرہ\n12')).toEqual(['rtl', 'rtl'])
  expect(directions('123')).toEqual(['ltr'])
})

test('the lines lie inside their frame', () => {
  const { width, height } = textSize(content('a\nb'), 0.1, canvas)
  const frame = { x: 10, y: 20, width, height }
  const { lines, fontSize } = drawText(content('a\nb', 5, { align: 'left' }), frame)
  expect(fontSize).toBeCloseTo(0.1 * Math.min(canvas.width, canvas.height), 6)
  expect(lines[0]!.y - fontSize).toBeGreaterThan(frame.y)
  expect(lines[1]!.y + 0.25 * fontSize).toBeLessThan(frame.y + height)
  expect(lines[1]!.y - lines[0]!.y).toBeCloseTo(1.25 * fontSize, 6)
  expect(lines[0]!.x).toBeGreaterThan(frame.x)
})

test('Ä and À are right in the font that has them mixed up', () => {
  const frame = { x: 0, y: 0, width: 100, height: 100 }
  const drawn = (font: TextContent['font']) => drawText(content('ÄÀÖ', 5, { font }), frame).lines[0]!.text
  expect(drawn('rubikMono')).toBe('äàÖ')
  expect(drawn('lobster')).toBe('ÄÀÖ')
})

test('the label is white behind dark text and black behind light text', () => {
  for (const dark of ['#1f1d19', '#b93a58', '#2f4358']) expect(labelColor(dark)).toBe('#ffffff')
  for (const light of ['#ffffff', '#f6efe2', '#c7c4bc', '#f2cfd0', '#a9bda0']) expect(labelColor(light)).toBe('#1f1d19')
})
