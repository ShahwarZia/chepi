<template>
  <div class="selection">
    <div class="line" :class="{ light }" :style="[css, lineStyle]" />
    <template v-if="!editor.isMoving">
      <button
        v-for="{ button, label } in buttons"
        :key="button"
        class="handle"
        :style="at(points[button])"
        :aria-label="label"
        @click.stop="emit('press', button)"
      >
        <AppIcon v-bind="LOOKS[button]" :size="16" />
      </button>
    </template>
    <div
      class="handle turn"
      :class="{ hidden: editor.isMoving && !holding }"
      aria-hidden="true"
      :style="at(points.turn)"
      @pointerdown.stop="pointerdown"
      @pointermove.stop="pointermove"
      @pointerup.stop="pointerup"
      @pointercancel.stop="pointerup"
      @click.stop
    >
      <AppIcon name="turn" :size="16" :stroke="2.4" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { type CSSProperties, computed, ref } from 'vue'
import { canvasSize, type Shape } from '../model/canvas'
import { buttonPoints, cornerToTurn, type CornerButton } from '../model/corners'
import type { Point } from '../model/placement'
import { centerOf, type FrameGesture, type Place } from '../model/polaroids'
import AppIcon from '../ui/AppIcon.vue'
import { useEditorStore } from './editor'
import { toCanvas } from './screenPosition'

type Button = Exclude<CornerButton, 'turn'>

const LOOKS = {
  delete: { name: 'remove', stroke: 2.4 },
  edit: { name: 'pencil', stroke: 2.4 },
  copy: { name: 'copy', stroke: 2.4 },
} as const

/** The frame around the selected Polaroid or sticker. One finger resizes and turns with its handle. */
const { place, shape, area, unit, light, buttons = [] } = defineProps<{
  place: Place
  shape: Shape
  area: () => DOMRect | undefined
  /** The place as CSS */
  css: CSSProperties
  /** A white frame with some distance, for stickers */
  light?: boolean
  /** How many units of the collage one pixel on the screen is */
  unit: number
  /** What else can be done with the selected thing. The names are for screen readers. */
  buttons?: { button: Button; label: string }[]
}>()
const emit = defineEmits<{ move: [gesture: FrameGesture]; press: [button: Button] }>()
const editor = useEditorStore()

/** In pixels. The touch areas are circles of 44 px, and the circles that are visible have 28 px. */
const OUTLINE = { distance: 6, minSide: 56, inset: 4, apart: 46 }
const outline = computed(() => (light ? OUTLINE : { ...OUTLINE, distance: 0, minSide: 0 }))
const lineStyle = computed(() => ({
  '--distance': `${outline.value.distance}px`,
  '--min-side': `${outline.value.minSide}px`,
  // The place has the number of the sticker, which would lift the line above the buttons.
  zIndex: 'auto',
}))

const inUnits = computed(() => {
  const { distance, minSide, inset, apart } = outline.value
  return { distance: distance * unit, minSide: minSide * unit, inset: inset * unit, apart: apart * unit }
})
/** A finger holds the turn handle. */
const holding = ref(false)
const turnAt = computed<CornerButton>((old) =>
  // The handle must not jump to another corner under the finger.
  holding.value && old ? old : cornerToTurn(place, canvasSize(shape), inUnits.value),
)
const points = computed(() =>
  buttonPoints(
    ['turn', ...buttons.map(({ button }) => button)],
    place,
    canvasSize(shape),
    inUnits.value,
    turnAt.value,
  ),
)

function at({ x, y }: Point): CSSProperties {
  const { width, height } = canvasSize(shape)
  return { left: `${(x / width) * 100}%`, top: `${(y / height) * 100}%` }
}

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
  holding.value = true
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
  holding.value = false
  editor.endGesture()
}
</script>

<style scoped>
.selection {
  position: absolute;
  inset: 0;
  /* Above everything that can be selected, which is stacked with its own numbers */
  z-index: 1000;
  pointer-events: none;
}

.line {
  /* Half a side is 50 percent, so a small frame gets a line that is further away. */
  --line: min(-1 * var(--distance), 50% - var(--min-side) / 2);
  position: absolute;
}

.line::before {
  content: '';
  position: absolute;
  inset: var(--line);
  /* The thin second line keeps it visible on dark pictures, and the white one on light ones. */
  box-shadow:
    0 0 0 2px var(--ink),
    0 0 0 3px var(--on-ink);
}

.line.light::before {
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
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--on-ink);
  pointer-events: auto;
}

.turn {
  cursor: grab;
}

.hidden {
  visibility: hidden;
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
