export const MAX_STEPS = 50

/** Every state is kept whole. States share their unchanged parts, so this needs little memory. */
export type History<T> = { past: readonly T[]; present: T; future: readonly T[] }

export function startHistory<T>(present: T): History<T> {
  return { past: [], present, future: [] }
}

/** Adds one step. A state that is the same object as the present one is not a change. */
export function addStep<T>(history: History<T>, next: T): History<T> {
  if (next === history.present) return history
  return { past: [...history.past, history.present].slice(-MAX_STEPS), present: next, future: [] }
}

export function undo<T>(history: History<T>): History<T> {
  const previous = history.past.at(-1)
  if (previous === undefined) return history
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  }
}

export function redo<T>(history: History<T>): History<T> {
  const [next, ...future] = history.future
  if (next === undefined) return history
  return { past: [...history.past, history.present], present: next, future }
}

/**
 * Changes every state. For photos that were chosen before the first step but are ready only
 * later: undoing another step must not take them away.
 */
export function changeAllSteps<T>(history: History<T>, change: (state: T) => T): History<T> {
  return {
    past: history.past.map(change),
    present: change(history.present),
    future: history.future.map(change),
  }
}
