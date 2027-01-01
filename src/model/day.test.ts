import { expect, test } from 'vitest'
import { dayOf } from './day'

const at = (month: number, day: number, hour: number, minute = 0) => new Date(2026, month - 1, day, hour, minute).getTime()

test('collages are named by calendar day', () => {
  const now = at(3, 1, 0, 5)
  expect(dayOf(at(3, 1, 0, 1), now)).toBe('today')
  expect(dayOf(at(2, 28, 23, 59), now)).toBe('yesterday')
  expect(dayOf(at(2, 28, 0), now)).toBe('yesterday')
  expect(dayOf(at(2, 27, 23, 59), now)).toBe('earlier')
})
