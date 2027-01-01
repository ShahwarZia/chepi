<template>
  <div class="tray">
    <p>{{ editor.selectedWaiting === null ? t('editor.waiting', photos.length) : t('editor.hintWaiting') }}</p>
    <div class="swipe-row">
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
import { useI18n } from 'vue-i18n'
import type { PlacedPhoto } from '../model/placement'
import { useEditorStore } from './editor'

/** Photos without a place in the layout. A tap selects one, the next tap in the collage puts it there. */
defineProps<{ photos: PlacedPhoto[] }>()
const { t } = useI18n()
const editor = useEditorStore()
</script>

<style scoped>
.tray {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
}

p {
  flex: none;
  /* Both texts need the same space, so the photos do not move when one is tapped. */
  min-width: 124px;
}

.swipe-row {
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
