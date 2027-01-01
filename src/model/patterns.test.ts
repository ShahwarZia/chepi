import { expect, test } from 'vitest'
import { COLORS } from '../editor/styleOptions'
import { SHAPE_IDS } from './canvas'
import { patternArea, patternPaths, PATTERNS, secondColor } from './patterns'

test('the short side of every shape is 732 units', () => {
  for (const shape of SHAPE_IDS) {
    const { width, height } = patternArea(shape)
    expect(Math.min(width, height)).toBeCloseTo(732, 6)
  }
})

test('the second colour follows from the first', () => {
  const second = COLORS.map(({ value }) => secondColor(value))
  const white = '#ffffff'
  expect(second).toEqual(['#c7c4bc', '#a9bda0', white, white, white, '#f2cfd0', white, '#f6efe2'])
  expect(secondColor('#fffbe0')).toBe('#c7c4bc')
  expect(secondColor('#3366cc')).toBe(white)
})

test('every pattern has valid numbers and reaches over the whole area', () => {
  for (const pattern of PATTERNS) {
    const area = patternArea('9:16')
    const reach = { x: 0, y: 0 }
    for (const { d } of patternPaths(pattern, area)) {
      expect(d, pattern).toMatch(/^M[-\d. MLlhvacz]+$/)
      const starts = [...d.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)] as const)
      reach.x = Math.max(reach.x, ...starts.map(([x]) => x))
      reach.y = Math.max(reach.y, ...starts.map(([, y]) => y))
    }
    expect(reach.x, pattern).toBeGreaterThan(area.width - 32)
    // Every stripe starts above the area and goes down through it.
    if (pattern !== 'stripes') expect(reach.y, pattern).toBeGreaterThan(area.height - 32)
  }
})
