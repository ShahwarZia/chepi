<template>
  <div
    class="handle"
    :style="{ left: `${position.x * 100}%`, top: `${position.y * 100}%` }"
    @pointerdown.stop="pointerdown"
    @pointermove.stop="pointermove"
    @pointerup.stop="pointerup"
    @pointercancel.stop="pointerup"
    @click.stop
  >
    <AppIcon name="turn" :size="16" :stroke="2.4" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { canvasSize } from '../model/canvas'
import { type Collage, collagePlaces } from '../model/collage'
import type { Point } from '../model/placement'
import { centerOf, turn } from '../model/polaroids'
import AppIcon from '../ui/AppIcon.vue'
import { useEditorStore } from './editor'
import { toCanvas } from './screenPosition'

/** The corner handle of the selected Polaroid. One finger resizes and turns with it. */
const { collage, slot, area } = defineProps<{ collage: Collage; slot: number; area: () => DOMRect | undefined }>()
const editor = useEditorStore()

const size = computed(() => canvasSize(collage.shape))
const place = computed(() => collagePlaces(collage)[slot]!)

/** From the centre of the frame: bottom right first, the others if that one is off the canvas. */
const CORNERS = [
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
] as const

function cornerAt([x, y]: readonly [number, number]): Point {
  const { frame, angle } = place.value
  const center = centerOf(frame)
  const corner = { x: center.x + (x * frame.width) / 2, y: center.y + (y * frame.height) / 2 }
  const { width, height } = size.value
  const turned = turn(corner, center, angle)
  return { x: turned.x / width, y: turned.y / height }
}

const corner = computed<readonly [number, number]>((old) => {
  // The handle must not jump to another corner while a finger holds it.
  if (editor.isMoving && old) return old
  const isOnCanvas = ({ x, y }: Point) => x >= 0 && x <= 1 && y >= 0 && y <= 1
  return CORNERS.find((option) => isOnCanvas(cornerAt(option))) ?? CORNERS[0]
})
const position = computed(() => cornerAt(corner.value))

let pointer: number | null = null
let start = { distance: 1, angle: 0 }

function measure(event: PointerEvent) {
  const finger = toCanvas(area(), collage.shape, { x: event.clientX, y: event.clientY })
  const center = centerOf(place.value.frame)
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
  editor.movePolaroid(slot, { from: center, to: center, scale: distance / start.distance, angle: angle - start.angle })
}

function pointerup(event: PointerEvent) {
  if (event.pointerId !== pointer) return
  pointer = null
  editor.endGesture()
}
</script>

<style scoped>
.handle {
  position: absolute;
  /* Above all nine Polaroids, which are stacked with their own numbers */
  z-index: 9;
  width: 44px;
  height: 44px;
  margin: -22px 0 0 -22px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--on-ink);
  cursor: grab;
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
