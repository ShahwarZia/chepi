export const MAX_STEPS = 50

/** Every state is kept whole. States share their unchanged parts, so this needs little memory. */
export type History<T> = { past: readonly T[]; present: T; future: readonly T[] }

export function startHistory<T>(present: T): History<T> {
  return { past: [], present, future: [] }
}

/** The steps of so many collages are kept on the phone. */
const MAX_WITH_STEPS = 5

/** The collages that keep their steps: the ones changed last. */
export function idsWithSteps(collages: readonly { id: string; changedAt: number }[]): Set<string> {
  const latest = [...collages].sort((a, b) => b.changedAt - a.changedAt).slice(0, MAX_WITH_STEPS)
  return new Set(latest.map(({ id }) => id))
}

/** Every state once: the undone ones too. */
export function allStates<T>({ past, present, future }: History<T>): T[] {
  return [...past, present, ...future]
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
 * Changes `first` and every state after it, also if it was undone. Nothing happens if this step is gone.
 * For photos that belong to one step, but are ready one after another.
 */
export function changeStepsFrom<T>(history: History<T>, first: T, change: (state: T) => T): History<T> {
  const states = allStates(history)
  const start = states.indexOf(first)
  if (start === -1) return history
  const changed = states.map((state, index) => (index < start ? state : change(state)))
  const now = history.past.length
  return { past: changed.slice(0, now), present: changed[now]!, future: changed.slice(now + 1) }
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
