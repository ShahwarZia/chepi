import { onUnmounted } from 'vue'
import { canvasSize } from '../model/canvas'
import { type Collage, collageRects } from '../model/collage'
import type { Point } from '../model/placement'
import { useEditorStore } from './editor'

/** A finger that moves less than this is a tap. */
const TAP_DISTANCE = 6

type Options = {
  frame: () => DOMRect | undefined
  collage: () => Collage
  enabled: () => boolean
}

/** One finger moves a photo inside its frame, two fingers also zoom it. */
export function usePhotoGestures({ frame, collage, enabled }: Options) {
  const editor = useEditorStore()
  const fingers = new Map<number, Point>()
  let slot: number | null = null
  let moving = false
  let suppressClick = false
  let start = { middle: { x: 0, y: 0 }, distance: 0 }

  function toCanvas({ x, y }: Point): Point {
    const box = frame()
    if (!box) return { x: 0, y: 0 }
    const scale = canvasSize(collage().shape).width / box.width
    return { x: (x - box.x) * scale, y: (y - box.y) * scale }
  }

  function photoAt(position: Point): number | null {
    const { x, y } = toCanvas(position)
    const index = collageRects(collage()).findIndex(
      (rect) => x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height,
    )
    return collage().slots[index] ? index : null
  }

  function measure() {
    const [first = { x: 0, y: 0 }, second = first] = fingers.values()
    return {
      middle: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
      distance: Math.hypot(first.x - second.x, first.y - second.y),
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
      slot = null
      moving = false
      suppressClick = false
    }
    if (!enabled() || fingers.size === 2) return
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    slot ??= photoAt({ x: event.clientX, y: event.clientY })
    restart()
  }

  function pointermove(event: PointerEvent) {
    if (!fingers.has(event.pointerId)) return
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (slot === null) return
    const now = measure()
    if (!moving) {
      const moved = Math.hypot(now.middle.x - start.middle.x, now.middle.y - start.middle.y)
      if (Math.max(moved, Math.abs(now.distance - start.distance)) < TAP_DISTANCE) return
      moving = true
      suppressClick = true
      editor.select(slot)
      // Keeps a mouse connected when it leaves the collage. Fingers always stay connected.
      if (event.currentTarget instanceof Element) event.currentTarget.setPointerCapture(event.pointerId)
      restart()
      return
    }
    editor.gesture(slot, {
      from: toCanvas(start.middle),
      to: toCanvas(now.middle),
      scale: start.distance > 0 ? now.distance / start.distance : 1,
    })
  }

  function pointerup(event: PointerEvent) {
    if (!fingers.delete(event.pointerId)) return
    if (fingers.size > 0) {
      restart()
      return
    }
    if (moving) editor.endGesture()
    slot = null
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
