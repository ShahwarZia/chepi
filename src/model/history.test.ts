import { expect, test } from 'vitest'
import { addStep, changeAllSteps, redo, startHistory, undo } from './history'

test('every step can be undone and redone', () => {
  let history = startHistory(0)
  for (let step = 1; step <= 5; step++) history = addStep(history, step)
  for (let step = 4; step >= 0; step--) {
    history = undo(history)
    expect(history.present).toBe(step)
  }
  expect(undo(history)).toBe(history)
  for (let step = 1; step <= 5; step++) {
    history = redo(history)
    expect(history.present).toBe(step)
  }
  expect(redo(history)).toBe(history)
})

test('a new step after undo removes the undone steps', () => {
  const history = addStep(undo(addStep(startHistory('a'), 'b')), 'c')
  expect(history).toEqual({ past: ['a'], present: 'c', future: [] })
})

test('it keeps 50 steps', () => {
  let history = startHistory(0)
  for (let step = 1; step <= 80; step++) history = addStep(history, step)
  expect(history.past).toHaveLength(50)
  expect(history.past[0]).toBe(30)
})

test('the same state is not a step', () => {
  const state = {}
  const history = startHistory(state)
  expect(addStep(history, state)).toBe(history)
})

test('a late change reaches every step', () => {
  const history = undo(addStep(addStep(startHistory(1), 2), 3))
  expect(changeAllSteps(history, (state) => state * 10)).toEqual({ past: [10], present: 20, future: [30] })
})
