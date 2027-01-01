<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { PlacedPhoto } from '../model/placement'
import { useEditorStore } from './editor'

/** Photos without a place in the layout. They come back with a larger layout. */
defineProps<{ photos: PlacedPhoto[] }>()
const { t } = useI18n()
const editor = useEditorStore()
</script>

<template>
  <div class="tray">
    <p>{{ t('editor.waiting', photos.length) }}</p>
    <div class="swipe-row">
      <img v-for="photo in photos" :key="photo.id" :src="editor.photoUrl(photo.id)" alt="" draggable="false" />
    </div>
  </div>
</template>

<style scoped>
.tray {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
}

p {
  flex: none;
}

.swipe-row {
  gap: 6px;
}

img {
  flex: none;
  width: 44px;
  height: 44px;
  object-fit: cover;
}
</style>
