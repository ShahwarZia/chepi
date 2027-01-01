<template>
  <div class="selection" :class="{ light }" :style="css">
    <button
      v-if="deleteLabel && !editor.isMoving"
      class="handle"
      :class="deleteCorner"
      :aria-label="deleteLabel"
      @click.stop="emit('delete')"
    >
      <AppIcon name="close" :size="16" :stroke="2.8" :style="upright" />
    </button>
    <div
      class="handle turn"
      aria-hidden="true"
      :class="turnCorner"
      @pointerdown.stop="pointerdown"
      @pointermove.stop="pointermove"
      @pointerup.stop="pointerup"
      @pointercancel.stop="pointerup"
      @click.stop
    >
      <AppIcon name="turn" :size="16" :stroke="2.4" :style="upright" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { type CSSProperties, computed } from 'vue'
import { canvasSize, type Shape } from '../model/canvas'
import type { Point } from '../model/placement'
import { centerOf, type FrameGesture, type Place, turn } from '../model/polaroids'
import AppIcon from '../ui/AppIcon.vue'
import { useEditorStore } from './editor'
import { toCanvas } from './screenPosition'

/** The frame around the selected Polaroid or sticker. One finger resizes and turns with its handle. */
const { place, shape, area, deleteLabel } = defineProps<{
  place: Place
  shape: Shape
  area: () => DOMRect | undefined
  /** The place as CSS */
  css: CSSProperties
  /** A white frame with some distance, for stickers */
  light?: boolean
  /** Shows a button to delete the selected thing. */
  deleteLabel?: string
}>()
const emit = defineEmits<{ move: [gesture: FrameGesture]; delete: [] }>()
const editor = useEditorStore()

/** From the centre of the frame, as directions */
const CORNERS = { 'top-right': [1, -1], 'top-left': [-1, -1], 'bottom-left': [-1, 1], 'bottom-right': [1, 1] } as const
type Corner = keyof typeof CORNERS

const upright = computed(() => ({ transform: `rotate(${-place.angle}deg)` }))

function isOnCanvas(corner: Corner): boolean {
  const { frame, angle } = place
  const center = centerOf(frame)
  const [x, y] = CORNERS[corner]
  const point = turn({ x: center.x + (x * frame.width) / 2, y: center.y + (y * frame.height) / 2 }, center, angle)
  const { width, height } = canvasSize(shape)
  return point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= height
}

/** The first corner that can be reached, because the others can hang over the edge. */
const deleteCorner = computed<Corner>(() => {
  const wanted: Corner[] = ['top-right', 'top-left', 'bottom-left', 'bottom-right']
  return wanted.find(isOnCanvas) ?? 'top-right'
})
const turnCorner = computed<Corner>((old) => {
  // The handle must not jump to another corner while a finger holds it.
  if (editor.isMoving && old) return old
  const wanted: Corner[] = ['bottom-right', 'bottom-left', 'top-right', 'top-left']
  const free = wanted.filter((corner) => !deleteLabel || corner !== deleteCorner.value)
  return free.find(isOnCanvas) ?? free[0]!
})

let pointer: number | null = null
let start = { distance: 1, angle: 0 }

function measure(event: PointerEvent) {
  const finger: Point = toCanvas(area(), shape, { x: event.clientX, y: event.clientY })
  const center = centerOf(place.frame)
  const [x, y] = [finger.x - center.x, finger.y - center.y]
  return { distance: Math.max(1, Math.hypot(x, y)), angle: (Math.atan2(y, x) * 180) / Math.PI, center }
}

function pointerdown(event: PointerEvent) {
  if (!event.isPrimary) return
  pointer = event.pointerId
  if (event.currentTarget instanceof Element) event.currentTarget.setPointerCapture(pointer)
  start = measure(event)
  editor.startGesture()
}

function pointermove(event: PointerEvent) {
  if (event.pointerId !== pointer) return
  const { distance, angle, center } = measure(event)
  emit('move', { from: center, to: center, scale: distance / start.distance, angle: angle - start.angle })
}

function pointerup(event: PointerEvent) {
  if (event.pointerId !== pointer) return
  pointer = null
  editor.endGesture()
}
</script>

<style scoped>
.selection {
  --distance: 0px;
  position: absolute;
  /* Above everything that can be selected, which is stacked with its own numbers */
  z-index: 1000;
  pointer-events: none;
}

.selection::before {
  content: '';
  position: absolute;
  inset: calc(-1 * var(--distance));
  /* The thin second line keeps it visible on dark pictures, and the white one on light ones. */
  box-shadow:
    0 0 0 2px var(--ink),
    0 0 0 3px var(--on-ink);
}

.selection.light {
  --distance: 6px;
}

.selection.light::before {
  border: 2px solid var(--on-ink);
  border-radius: var(--radius-handle);
  box-shadow:
    0 0 0 1px var(--backdrop),
    inset 0 0 0 1px var(--backdrop);
}

.handle {
  position: absolute;
  width: 44px;
  height: 44px;
  margin: -22px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--on-ink);
  pointer-events: auto;
}

.turn {
  cursor: grab;
}

.top-right,
.top-left {
  top: calc(-1 * var(--distance));
}

.bottom-right,
.bottom-left {
  bottom: calc(-1 * var(--distance));
}

.top-right,
.bottom-right {
  right: calc(-1 * var(--distance));
}

.top-left,
.bottom-left {
  left: calc(-1 * var(--distance));
}

.handle::before {
  content: '';
  position: absolute;
  width: 28px;
  height: 28px;
  border: 2px solid var(--on-ink);
  border-radius: 50%;
  background: var(--ink);
}

.handle :deep(svg) {
  position: relative;
}
</style>
