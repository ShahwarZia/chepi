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

test('dots have a line exactly in the middle and the same gap to all four sides', () => {
  for (const shape of SHAPE_IDS) {
    const area = patternArea(shape)
    const d = patternPaths('dots', area)[0]!.d
    const centers = [...d.matchAll(/M(-?[\d.]+) (-?[\d.]+)a/g)].map(([, x, y]) => [Number(x) + 3.5, Number(y)] as const)
    for (const [axis, side] of [area.width, area.height].entries()) {
      const at = [...new Set(centers.map((center) => Math.round(center[axis]! * 100) / 100))].sort((a, b) => a - b)
      expect(at[0]).toBeCloseTo(7.32, 1)
      expect(at.at(-1)).toBeCloseTo(side - 7.32, 1)
      expect(at[(at.length - 1) / 2]).toBeCloseTo(side / 2, 1)
      expect(Math.abs(at[1]! - at[0]! - 18)).toBeLessThan(0.5)
    }
  }
})

test('checks are the same on all sides, and a point of the scales is exactly in the middle', () => {
  for (const shape of SHAPE_IDS) {
    const { width, height } = patternArea(shape)
    const [columns, rows] = patternPaths('checks', { width, height }).map(({ d }) => d)
    const bands = [...columns!.matchAll(/M([\d.]+) 0h([\d.]+)v/g)].map(([, x, w]) => [Number(x), Number(w)] as const)
    expect(bands[0]![0]).toBe(0)
    expect(bands.at(-1)![0] + bands.at(-1)![1]).toBeCloseTo(width, 1)
    const middle = bands[(bands.length - 1) / 2]!
    expect(middle[0] + middle[1] / 2).toBeCloseTo(width / 2, 1)
    expect(rows!.match(/M/g)!.length % 2).toBe(1)

    const [scales] = patternPaths('scales', { width, height }).map(({ d }) => d)
    const points = [...scales!.matchAll(/M(-?[\d.]+) (-?[\d.]+)a/g)]
    const inMiddle = points.filter(([, x, y]) => Math.hypot(Number(x) - width / 2, Number(y) - height / 2) < 0.01)
    expect(inMiddle).toHaveLength(1)
  }
})
