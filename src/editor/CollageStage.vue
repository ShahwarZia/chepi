<template>
  <div class="stage" v-on="gestures.on" @click="editor.select(null)" @click.capture="gestures.clickCapture">
    <CanvasFrame :shape="collage.shape" class="space">
      <CollageView :collage :url="editor.photoUrl" />
      <template v-for="({ photo, frameStyle, photoStyle }, slot) in places" :key="slot">
        <div v-if="!photo && editor.loadingSlots.has(slot)" class="slot" :style="frameStyle">
          <span class="photo loading" :style="photoStyle" />
        </div>
        <button
          v-else-if="!photo || editor.mode === 'pictures' || editor.selectedWaiting !== null || canMovePolaroids"
          class="slot"
          :class="{ framed: canMovePolaroids && slot === editor.selectedFrame }"
          :style="frameStyle"
          :aria-label="photo ? t('editor.photo', { number: slot + 1 }) : t('editor.addPhoto')"
          :aria-pressed="photo ? slot === editor.selectedSlot || slot === editor.selectedFrame : undefined"
          @click.stop="tap(slot)"
        >
          <span class="photo" :class="{ selected: slot === editor.selectedSlot }" :style="photoStyle">
            <AppIcon v-if="!photo" name="plus" :size="28" />
          </span>
        </button>
      </template>
      <GridLines v-if="canMoveLines" :collage />
      <PolaroidHandle
        v-if="canMovePolaroids && editor.selectedFrame !== null"
        :collage
        :slot="editor.selectedFrame"
        :area="area.frame"
      />
      <div ref="frame" class="measure" />
    </CanvasFrame>
    <PhotoInput ref="input" @click.stop @pick="addPicked" />
  </div>
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { canvasSize, type Rect } from '../model/canvas'
import { type Collage, collagePlaces, cornerRadius, drawOrder, slotAt } from '../model/collage'
import PhotoInput from '../photos/PhotoInput.vue'
import AppIcon from '../ui/AppIcon.vue'
import CanvasFrame from '../ui/CanvasFrame.vue'
import CollageView from '../ui/CollageView.vue'
import { useEditorStore } from './editor'
import GridLines from './GridLines.vue'
import PolaroidHandle from './PolaroidHandle.vue'
import { useFingers } from './useFingers'
import { useLineDrag } from './useLineDrag'

const { collage } = defineProps<{ collage: Collage }>()
const { t } = useI18n()
const editor = useEditorStore()

/** The place of a rectangle inside a larger one, in percent. */
function inside(rect: Rect, outer: Rect) {
  return {
    left: `${((rect.x - outer.x) / outer.width) * 100}%`,
    top: `${((rect.y - outer.y) / outer.height) * 100}%`,
    width: `${(rect.width / outer.width) * 100}%`,
    height: `${(rect.height / outer.height) * 100}%`,
  }
}

const places = computed(() => {
  const canvas = { x: 0, y: 0, ...canvasSize(collage.shape) }
  const order = drawOrder(collage)
  return collagePlaces(collage).map(({ frame, photo, angle }, slot) => {
    const radius = cornerRadius(collage, photo)
    return {
      photo: collage.slots[slot] ?? null,
      // Not the order of the elements: moving an element would end the gesture that started on it.
      frameStyle: { ...inside(frame, canvas), transform: `rotate(${angle}deg)`, zIndex: order.indexOf(slot) },
      photoStyle: {
        ...inside(photo, frame),
        borderRadius: `${(radius / photo.width) * 100}% / ${(radius / photo.height) * 100}%`,
      },
    }
  })
})

const isFree = computed(() => collage.arrangement.direction === 'free')
const canMoveFrames = computed(() => editor.mode === 'frames' && editor.framesPanel === null)
const canMoveLines = computed(() => canMoveFrames.value && !isFree.value)
const canMovePolaroids = computed(() => canMoveFrames.value && isFree.value)

const frame = useTemplateRef('frame')
const area = { frame: () => frame.value?.getBoundingClientRect(), collage: () => collage }

const photoGestures = useFingers({
  ...area,
  enabled: () => editor.mode === 'pictures',
  pick(finger, _, current) {
    if (current !== null) return current
    const slot = slotAt(collage, finger)
    return slot !== null && collage.slots[slot] ? slot : null
  },
  begin: editor.select,
  move: editor.gesture,
})
const polaroidGestures = useFingers({
  ...area,
  enabled: () => canMovePolaroids.value,
  // Two fingers move the selected Polaroid, wherever they are. That helps with small ones.
  pick: (finger, count, current) => (count > 1 ? editor.selectedFrame : null) ?? current ?? slotAt(collage, finger),
  begin: editor.beginPolaroid,
  move: editor.movePolaroid,
})
const lineDrag = useLineDrag({ ...area, enabled: () => canMoveLines.value })

const gestures = computed(() => {
  const inFrames = isFree.value ? polaroidGestures : lineDrag
  const { clickCapture, ...on } = editor.mode === 'pictures' ? photoGestures : inFrames
  return { clickCapture, on }
})

const input = useTemplateRef('input')
let slotToFill = 0

function tap(slot: number) {
  if (editor.tapSlot(slot)) return
  slotToFill = slot
  input.value?.open()
}

function addPicked([file]: File[]) {
  if (file) editor.addPhotoFrom(file, slotToFill)
}
</script>

<style scoped>
.stage {
  flex: 1;
  min-height: 0;
  padding: 16px;
  background: var(--grey-2);
  /* Polaroids may reach over the edge, but not over the buttons around the collage. */
  overflow: clip;
  isolation: isolate;
  /* Gestures move the photos, never the page. */
  touch-action: none;
}

.measure {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.selected {
  border: 4px solid var(--ink);
}

.space {
  height: 100%;
}

.slot {
  position: absolute;
}

.framed {
  box-shadow: 0 0 0 2px var(--ink);
}

.photo {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
}

.loading {
  background: var(--grey-4);
  animation: pulse 1.2s ease-in-out infinite alternate;
}

@keyframes pulse {
  from {
    opacity: 0;
  }
}
</style>
