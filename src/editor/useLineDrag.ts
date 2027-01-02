import type { Collage } from '../model/collage'
import { gridLines, type Line } from '../model/lines'
import { canvasSize } from '../model/canvas'
import type { Point } from '../model/placement'
import { useEditorStore } from './editor'
import { TAP_DISTANCE, toCanvas, unitsPerPixel } from './screenPosition'

/** So close to a line, in pixels, a finger takes hold of it. Half of a 44 px button. */
const REACH = 22
const SNAP_DISTANCE = 5

type Options = {
  frame: () => DOMRect | undefined
  collage: () => Collage
  enabled: () => boolean
}

type Drag = { pointer: number; line: Line; upright: boolean; position: number; start: Point; moving: boolean }

/** One finger drags a line between photos. */
export function useLineDrag({ frame, collage, enabled }: Options) {
  const editor = useEditorStore()
  let drag: Drag | null = null
  let suppressClick = false
  let down: Point = { x: 0, y: 0 }

  function nearestLine(finger: Point) {
    const box = frame()
    const { shape, arrangement, style } = collage()
    if (arrangement.direction === 'free') return undefined
    const reach = REACH * unitsPerPixel(box, shape)
    const { x, y } = toCanvas(box, shape, finger)
    return gridLines(arrangement, style, canvasSize(shape))
      .map(({ line, segment }) => {
        const [across, along] = segment.upright ? [x, y] : [y, x]
        const beyond = Math.max(segment.start - along, along - segment.start - segment.length, 0)
        return { line, segment, distance: Math.hypot(across - segment.position, beyond) }
      })
      .filter(({ distance }) => distance <= reach)
      .sort((a, b) => a.distance - b.distance)[0]
  }

  function pointerdown(event: PointerEvent) {
    if (!event.isPrimary) return
    if (drag?.moving) editor.endGesture()
    drag = null
    suppressClick = false
    if (!enabled()) return
    const start = (down = { x: event.clientX, y: event.clientY })
    const found = nearestLine(start)
    if (!found) return
    const { upright, position } = found.segment
    drag = { pointer: event.pointerId, line: found.line, upright, position, start, moving: false }
  }

  function pointermove(event: PointerEvent) {
    // A drag beside the lines is no tap on the sticker below it.
    if (event.buttons > 0 && Math.hypot(event.clientX - down.x, event.clientY - down.y) >= TAP_DISTANCE) suppressClick = true
    if (drag?.pointer !== event.pointerId) return
    const moved = drag.upright ? event.clientX - drag.start.x : event.clientY - drag.start.y
    if (!drag.moving) {
      if (Math.abs(moved) < TAP_DISTANCE) return
      // The line starts to move from here, so it does not jump.
      drag.moving = true
      drag.start = { x: event.clientX, y: event.clientY }
      suppressClick = true
      if (event.currentTarget instanceof Element) event.currentTarget.setPointerCapture(event.pointerId)
      editor.startGesture()
      return
    }
    const scale = unitsPerPixel(frame(), collage().shape)
    editor.dragLine(drag.line, drag.position + moved * scale, SNAP_DISTANCE * scale)
  }

  function pointerup(event: PointerEvent) {
    if (drag?.pointer !== event.pointerId) return
    if (drag.moving) editor.endGesture()
    drag = null
  }

  /** After a drag the browser may still send a click. It would act on the photo below. */
  function clickCapture(event: MouseEvent) {
    if (suppressClick) event.stopPropagation()
    suppressClick = false
  }

  return { pointerdown, pointermove, pointerup, pointercancel: pointerup, clickCapture }
}
