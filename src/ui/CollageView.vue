<script setup lang="ts">
import { computed } from 'vue'
import { canvasSize } from '../model/canvas'
import { type Collage, collageRects } from '../model/collage'
import { visibleRect } from '../model/placement'

const { collage, url } = defineProps<{
  collage: Collage
  /** The address of a photo, or nothing while it is not loaded yet. */
  url: (photoId: string) => string | undefined
}>()

const size = computed(() => canvasSize(collage.shape))

const slots = computed(() =>
  collageRects(collage).map((rect, index) => {
    const photo = collage.slots[index] ?? null
    if (!photo) return { rect, photo: null, viewBox: '' }
    const visible = visibleRect(photo, rect)
    const viewBox = [
      visible.x * photo.width,
      visible.y * photo.height,
      visible.width * photo.width,
      visible.height * photo.height,
    ].join(' ')
    return { rect, photo, viewBox }
  }),
)
</script>

<template>
  <svg :viewBox="`0 0 ${size.width} ${size.height}`" aria-hidden="true">
    <rect :width="size.width" :height="size.height" :fill="collage.style.color" />
    <template v-for="({ rect, photo, viewBox }, index) in slots" :key="index">
      <svg v-if="photo && url(photo.id)" v-bind="rect" :viewBox preserveAspectRatio="none">
        <image :href="url(photo.id)" :width="photo.width" :height="photo.height" preserveAspectRatio="none" />
      </svg>
      <rect v-else v-bind="rect" class="empty" />
    </template>
  </svg>
</template>

<style scoped>
svg {
  display: block;
}

.empty {
  fill: var(--grey-3);
}
</style>
