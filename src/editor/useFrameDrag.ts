import { canvasSize } from '../model/canvas'
import { type Collage, isGrid, isPlayful } from '../model/collage'
import { gridLines } from '../model/lines'
import type { Point } from '../model/placement'
import { playfulHandles } from '../model/playful'
import { useEditorStore } from './editor'
import { HANDLE_INSET, TAP_DISTANCE, toCanvas, unitsPerPixel } from './screenPosition'

/** So close to a line or a handle, in pixels, a finger takes hold of it. Half of a 44 px button. */
const REACH = 22
const SNAP_DISTANCE = 5

type Options = {
  frame: () => DOMRect | undefined
  collage: () => Collage
  enabled: () => boolean
}

/** Something that a finger can take hold of. */
type Target = {
  distance: number
  /** The direction in which it moves. Null for all directions. */
  axis: 'x' | 'y' | null
  /** Both are in units of the canvas: how far the finger has moved, and how many units one pixel is. */
  move: (by: Point, unit: number) => void
}

type Drag = { pointer: number; target: Target; start: Point; moving: boolean }

/** One finger drags a line between photos, or a round handle. */
export function useFrameDrag({ frame, collage, enabled }: Options) {
  const editor = useEditorStore()
  let drag: Drag | null = null
  let suppressClick = false
  let down: Point = { x: 0, y: 0 }

  function targetsAt(finger: Point): Target[] {
    const box = frame()
    const { shape, arrangement, style } = collage()
    const canvas = canvasSize(shape)
    const { x, y } = toCanvas(box, shape, finger)
    if (isPlayful(arrangement)) {
      const inset = HANDLE_INSET * unitsPerPixel(box, shape)
      return playfulHandles(arrangement, style, canvas, inset).map(({ handle, at }) => ({
        distance: Math.hypot(x - at.x, y - at.y),
        axis: handle.kind === 'point' ? null : 'x',
        move: (by) => editor.dragHandle(handle, { x: at.x + by.x, y: at.y + by.y }, inset),
      }))
    }
    if (!isGrid(arrangement)) return []
    return gridLines(arrangement, style, canvas).map(({ line, segment }) => {
      const axis = segment.upright ? 'x' : 'y'
      const [across, along] = segment.upright ? [x, y] : [y, x]
      const beyond = Math.max(segment.start - along, along - segment.start - segment.length, 0)
      return {
        distance: Math.hypot(across - segment.position, beyond),
        axis,
        move: (by, unit) => editor.dragLine(line, segment.position + by[axis], SNAP_DISTANCE * unit),
      }
    })
  }

  function pointerdown(event: PointerEvent) {
    if (!event.isPrimary) return
    if (drag?.moving) editor.endGesture()
    drag = null
    suppressClick = false
    if (!enabled()) return
    const start = (down = { x: event.clientX, y: event.clientY })
    const reach = REACH * unitsPerPixel(frame(), collage().shape)
    const target = targetsAt(start)
      .filter(({ distance }) => distance <= reach)
      .sort((a, b) => a.distance - b.distance)[0]
    if (target) drag = { pointer: event.pointerId, target, start, moving: false }
  }

  function pointermove(event: PointerEvent) {
    // A drag beside the lines is no tap on the sticker below it.
    if (event.buttons > 0 && Math.hypot(event.clientX - down.x, event.clientY - down.y) >= TAP_DISTANCE) suppressClick = true
    if (drag?.pointer !== event.pointerId) return
    const { target, start } = drag
    const moved = { x: event.clientX - start.x, y: event.clientY - start.y }
    if (!drag.moving) {
      if (Math.abs(target.axis ? moved[target.axis] : Math.hypot(moved.x, moved.y)) < TAP_DISTANCE) return
      // It starts to move from here, so it does not jump.
      drag.moving = true
      drag.start = { x: event.clientX, y: event.clientY }
      suppressClick = true
      if (event.currentTarget instanceof Element) event.currentTarget.setPointerCapture(event.pointerId)
      editor.startGesture()
      return
    }
    const unit = unitsPerPixel(frame(), collage().shape)
    target.move({ x: moved.x * unit, y: moved.y * unit }, unit)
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
