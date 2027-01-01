<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { canvasSize } from '../model/canvas'
import { type Collage, collageRects } from '../model/collage'
import PhotoInput from '../photos/PhotoInput.vue'
import AppIcon from '../ui/AppIcon.vue'
import CanvasFrame from '../ui/CanvasFrame.vue'
import CollageView from '../ui/CollageView.vue'
import { useEditorStore } from './editor'

const { collage } = defineProps<{ collage: Collage }>()
const { t } = useI18n()
const editor = useEditorStore()

const places = computed(() => {
  const size = canvasSize(collage.shape)
  return collageRects(collage).map((rect, index) => ({
    photo: collage.slots[index] ?? null,
    style: {
      left: `${(rect.x / size.width) * 100}%`,
      top: `${(rect.y / size.height) * 100}%`,
      width: `${(rect.width / size.width) * 100}%`,
      height: `${(rect.height / size.height) * 100}%`,
    },
  }))
})

const input = useTemplateRef('input')
let slotToFill = 0

function fill(slot: number) {
  slotToFill = slot
  input.value?.open()
}

function addPicked([file]: File[]) {
  if (file) editor.addPhotoFrom(file, slotToFill)
}
</script>

<template>
  <div class="stage">
    <CanvasFrame :shape="collage.shape" class="space">
      <CollageView :collage :url="editor.photoUrl" />
      <template v-for="({ photo, style }, slot) in places" :key="slot">
        <div v-if="!photo && editor.loadingSlots.has(slot)" class="slot loading" :style />
        <button v-else-if="!photo" class="slot" :style :aria-label="t('editor.addPhoto')" @click="fill(slot)">
          <AppIcon name="plus" :size="28" />
        </button>
      </template>
    </CanvasFrame>
    <PhotoInput ref="input" @pick="addPicked" />
  </div>
</template>

<style scoped>
.stage {
  flex: 1;
  min-height: 0;
  padding: 16px;
  background: var(--grey-2);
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
