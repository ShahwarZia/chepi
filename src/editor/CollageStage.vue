<template>
  <div class="stage" v-on="gestures[editor.mode]" @click="editor.select(null)" @click.capture="endDrag">
    <CanvasFrame :shape="collage.shape" class="space">
      <CollageView :collage :url="editor.photoUrl" />
      <template v-for="({ photo, style }, slot) in places" :key="slot">
        <div v-if="!photo && editor.loadingSlots.has(slot)" class="slot loading" :style />
        <button v-else-if="!photo" class="slot" :style :aria-label="t('editor.addPhoto')" @click.stop="tap(slot)">
          <AppIcon name="plus" :size="28" />
        </button>
        <button
          v-else-if="editor.mode === 'pictures' || editor.selectedWaiting !== null"
          class="slot"
          :class="{ selected: slot === editor.selectedSlot }"
          :style
          :aria-label="t('editor.photo', { number: slot + 1 })"
          :aria-pressed="slot === editor.selectedSlot"
          @click.stop="tap(slot)"
        />
      </template>
      <GridLines v-if="editor.mode === 'frames' && editor.framesPanel === null" :collage />
      <div ref="frame" class="measure" />
    </CanvasFrame>
    <PhotoInput ref="input" @click.stop @pick="addPicked" />
  </div>
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { canvasSize } from '../model/canvas'
import { type Collage, collageRects, cornerRadius } from '../model/collage'
import PhotoInput from '../photos/PhotoInput.vue'
import AppIcon from '../ui/AppIcon.vue'
import CanvasFrame from '../ui/CanvasFrame.vue'
import CollageView from '../ui/CollageView.vue'
import { useEditorStore } from './editor'
import GridLines from './GridLines.vue'
import { useLineDrag } from './useLineDrag'
import { usePhotoGestures } from './usePhotoGestures'

const { collage } = defineProps<{ collage: Collage }>()
const { t } = useI18n()
const editor = useEditorStore()

const places = computed(() => {
  const size = canvasSize(collage.shape)
  return collageRects(collage).map((rect, index) => {
    const radius = cornerRadius(collage, rect)
    return {
      photo: collage.slots[index] ?? null,
      style: {
        left: `${(rect.x / size.width) * 100}%`,
        top: `${(rect.y / size.height) * 100}%`,
        width: `${(rect.width / size.width) * 100}%`,
        height: `${(rect.height / size.height) * 100}%`,
        borderRadius: `${(radius / rect.width) * 100}% / ${(radius / rect.height) * 100}%`,
      },
    }
  })
})

const frame = useTemplateRef('frame')
const area = { frame: () => frame.value?.getBoundingClientRect(), collage: () => collage }
const { clickCapture: endPhoto, ...moveAPhoto } = usePhotoGestures({
  ...area,
  enabled: () => editor.mode === 'pictures',
})
const { clickCapture: endLine, ...moveALine } = useLineDrag({
  ...area,
  enabled: () => editor.mode === 'frames' && editor.framesPanel === null,
})
const gestures = { pictures: moveAPhoto, frames: moveALine }

function endDrag(event: MouseEvent) {
  if (editor.mode === 'pictures') endPhoto(event)
  else endLine(event)
}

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
