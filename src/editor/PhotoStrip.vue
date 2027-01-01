<template>
  <div class="strip" :class="{ alone: photos.length === 0 }">
    <p role="status">{{ text }}</p>
    <div v-if="photos.length > 0" class="swipe-row">
      <button
        v-for="(photo, index) in photos"
        :key="photo.id"
        :aria-label="t('editor.waitingPhoto', { number: index + 1 })"
        :aria-pressed="photo.id === editor.selectedWaiting"
        @click="editor.tapWaiting(photo.id)"
      >
        <img :src="editor.photoUrl(photo.id)" alt="" draggable="false" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { PlacedPhoto } from '../model/placement'
import { useEditorStore } from './editor'

/**
 * Shows which photo is being opened, and the photos without a place in the layout. A tap selects one
 * of them, the next tap in the collage puts it there.
 */
const { photos } = defineProps<{ photos: PlacedPhoto[] }>()
const { t } = useI18n()
const editor = useEditorStore()

const text = computed(() => {
  if (editor.selectedWaiting !== null) return t('editor.hintWaiting')
  return editor.progress ? t('editor.opening', editor.progress) : t('editor.waiting', photos.length)
})
</script>

<style scoped>
.strip {
  flex: none;
  height: 56px;
  padding-left: 16px;
  display: flex;
  align-items: center;
  gap: 10px;
  background: var(--grey-2);
}

.alone {
  padding-right: 16px;
  justify-content: center;
}

p {
  flex: none;
}

/* All texts need the same space, so the photos do not move when one is tapped. */
.strip:not(.alone) p {
  min-width: 124px;
}

.swipe-row {
  min-width: 0;
  padding-right: 16px;
  gap: 6px;
}

button {
  position: relative;
  flex: none;
  width: 44px;
  height: 44px;
}

button[aria-pressed='true']::after {
  content: '';
  position: absolute;
  inset: 0;
  border: 4px solid var(--ink);
}

img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
