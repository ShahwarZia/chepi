<template>
  <div class="selection" :class="{ light }" :style="[css, lineStyle]">
    <template v-if="!editor.isMoving">
      <button
        v-for="{ button, label, icon, stroke, corner } in shown"
        :key="button"
        class="handle"
        :class="corner"
        :aria-label="label"
        @click.stop="emit('press', button)"
      >
        <AppIcon :name="icon" :size="16" :stroke :style="upright" />
      </button>
    </template>
    <div
      class="handle turn"
      aria-hidden="true"
      :class="corners.turn"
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
import { buttonCorners, type CornerButton } from '../model/corners'
import type { Point } from '../model/placement'
import { centerOf, type FrameGesture, type Place } from '../model/polaroids'
import AppIcon from '../ui/AppIcon.vue'
import { useEditorStore } from './editor'
import { toCanvas } from './screenPosition'

type Button = Exclude<CornerButton, 'turn'>

const LOOKS = {
  delete: { icon: 'close', stroke: 2.8 },
  edit: { icon: 'pencil', stroke: 2.4 },
  copy: { icon: 'copy', stroke: 2.4 },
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

const upright = computed(() => ({ transform: `rotate(${-place.angle}deg)` }))

/** In pixels. Buttons that are 44 px wide need more than that, so that the middle stays free for a finger. */
const DISTANCE = 6
const MIN_SIDE = 56
const outline = computed(() => (light ? { distance: DISTANCE, minSide: MIN_SIDE } : { distance: 0, minSide: 0 }))
const lineStyle = computed(() => ({ '--distance': `${outline.value.distance}px`, '--min-side': `${outline.value.minSide}px` }))

const corners = computed<ReturnType<typeof buttonCorners>>((old) => {
  // The handle must not jump to another corner while a finger holds it.
  if (editor.isMoving && old) return old
  const { distance, minSide } = outline.value
  return buttonCorners(['turn', ...buttons.map(({ button }) => button)], place, canvasSize(shape), {
    distance: distance * unit,
    minSide: minSide * unit,
  })
})
const shown = computed(() =>
  buttons.flatMap((button) => {
    const corner = corners.value[button.button]
    return corner ? [{ ...button, ...LOOKS[button.button], corner }] : []
  }),
)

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
  /* Half a side is 50 percent, so a small frame gets a line that is further away. */
  --line: min(-1 * var(--distance), 50% - var(--min-side) / 2);
  position: absolute;
  /* Above everything that can be selected, which is stacked with its own numbers */
  z-index: 1000;
  pointer-events: none;
}

.selection::before {
  content: '';
  position: absolute;
  inset: var(--line);
  /* The thin second line keeps it visible on dark pictures, and the white one on light ones. */
  box-shadow:
    0 0 0 2px var(--ink),
    0 0 0 3px var(--on-ink);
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
  top: var(--line);
}

.bottom-right,
.bottom-left {
  bottom: var(--line);
}

.top-right,
.bottom-right {
  right: var(--line);
}

.top-left,
.bottom-left {
  left: var(--line);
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
