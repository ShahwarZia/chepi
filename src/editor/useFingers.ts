import { onUnmounted } from 'vue'
import type { Collage } from '../model/collage'
import type { Point } from '../model/placement'
import { type FrameGesture, normalAngle } from '../model/polaroids'
import { useEditorStore } from './editor'
import { TAP_DISTANCE, toCanvas as toCanvasOf } from './screenPosition'

type Options<Id> = {
  frame: () => DOMRect | undefined
  collage: () => Collage
  enabled: () => boolean
  /** What the fingers move. `current` is the choice of the fingers before this one. */
  pick: (finger: Point, count: number, current: Id | null) => Id | null
  /** The fingers start to move it. */
  begin: (id: Id) => void
  move: (id: Id, gesture: FrameGesture) => void
}

/** One finger moves something, two fingers also resize and turn it. Positions are in canvas units. */
export function useFingers<Id extends number | string>({ frame, collage, enabled, pick, begin, move }: Options<Id>) {
  const editor = useEditorStore()
  const fingers = new Map<number, Point>()
  let target: Id | null = null
  let moving = false
  let suppressClick = false
  let start = { middle: { x: 0, y: 0 }, distance: 0, angle: 0 }

  const toCanvas = (position: Point) => toCanvasOf(frame(), collage().shape, position)

  function measure() {
    const [first = { x: 0, y: 0 }, second = first] = fingers.values()
    return {
      middle: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
      distance: Math.hypot(first.x - second.x, first.y - second.y),
      angle: (Math.atan2(second.y - first.y, second.x - first.x) * 180) / Math.PI,
    }
  }

  /** The gesture continues from here, so nothing jumps when a finger is added or lifted. */
  function restart() {
    start = measure()
    if (moving) editor.startGesture()
  }

  function pointerdown(event: PointerEvent) {
    // A lost "pointerup" must not leave a finger behind: a first finger always starts anew.
    if (event.isPrimary) {
      if (moving) editor.endGesture()
      fingers.clear()
      target = null
      moving = false
      suppressClick = false
    }
    if (!enabled() || fingers.size === 2) return
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    target = pick(toCanvas({ x: event.clientX, y: event.clientY }), fingers.size, target)
    restart()
  }

  function pointermove(event: PointerEvent) {
    if (!fingers.has(event.pointerId)) return
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const now = measure()
    if (!moving) {
      const moved = Math.hypot(now.middle.x - start.middle.x, now.middle.y - start.middle.y)
      // How far a finger has gone around the middle, for fingers that only turn
      const turned = (Math.abs(normalAngle(now.angle - start.angle)) * Math.PI * start.distance) / 360
      if (Math.max(moved, turned, Math.abs(now.distance - start.distance)) < TAP_DISTANCE) return
      // Also if there is nothing to move: a drag is never a tap on the sticker below it.
      suppressClick = true
      if (target === null) return
      moving = true
      begin(target)
      // Keeps a mouse connected when it leaves the collage. Fingers always stay connected.
      if (event.currentTarget instanceof Element) event.currentTarget.setPointerCapture(event.pointerId)
      restart()
      return
    }
    if (target !== null) move(target, {
      from: toCanvas(start.middle),
      to: toCanvas(now.middle),
      scale: start.distance > 0 ? now.distance / start.distance : 1,
      angle: fingers.size > 1 ? normalAngle(now.angle - start.angle) : null,
    })
  }

  function pointerup(event: PointerEvent) {
    if (!fingers.delete(event.pointerId)) return
    if (fingers.size > 0) {
      restart()
      return
    }
    if (moving) editor.endGesture()
    target = null
    moving = false
  }

  /** After a drag the browser may still send a click. It would change the selection. */
  function clickCapture(event: MouseEvent) {
    if (suppressClick) event.stopPropagation()
    suppressClick = false
  }

  onUnmounted(() => editor.endGesture())

  return { pointerdown, pointermove, pointerup, pointercancel: pointerup, clickCapture }
}
