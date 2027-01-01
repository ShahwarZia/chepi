<template>
  <svg :viewBox="`0 0 ${size.width} ${size.height}`" aria-hidden="true">
    <rect :width="size.width" :height="size.height" :fill="collage.style.color" />
    <template v-for="({ rect, radius, photo, viewBox }, index) in slots" :key="index">
      <clipPath v-if="radius > 0" :id="`${id}-${index}`">
        <rect v-bind="rect" :rx="radius" />
      </clipPath>
      <g v-if="photo && url(photo.id)" :clip-path="radius > 0 ? `url(#${id}-${index})` : undefined">
        <svg v-bind="rect" :viewBox preserveAspectRatio="none">
          <image :href="url(photo.id)" :width="photo.width" :height="photo.height" preserveAspectRatio="none" />
        </svg>
      </g>
      <rect v-else v-bind="rect" :rx="radius" class="empty" />
    </template>
  </svg>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { canvasSize, type Rect } from '../model/canvas'
import { type Collage, collageRects, cornerRadius } from '../model/collage'
import { visibleRect } from '../model/placement'

const { collage, url } = defineProps<{
  collage: Collage
  /** The address of a photo, or nothing while it is not loaded yet. */
  url: (photoId: string) => string | undefined
}>()

const id = useId()
const size = computed(() => canvasSize(collage.shape))

/**
 * Photos without space between them often meet inside one pixel of the screen. The background would
 * shine through there as a thin line. So each photo reaches a little under the next one.
 */
function overlap(rect: Rect): Rect {
  const { width, height } = size.value
  const { gap, edge } = collage.style
  if (gap > 0) return rect
  const shortSide = Math.min(width, height)
  const extra = shortSide * 0.004
  const isLast = (end: number, side: number) => end > side - edge * shortSide - 1
  return {
    ...rect,
    width: rect.width + (isLast(rect.x + rect.width, width) ? 0 : extra),
    height: rect.height + (isLast(rect.y + rect.height, height) ? 0 : extra),
  }
}

const slots = computed(() =>
  collageRects(collage).map((rect, index) => {
    const photo = collage.slots[index] ?? null
    const radius = cornerRadius(collage, rect)
    if (!photo) return { rect, radius, photo: null, viewBox: '' }
    const visible = visibleRect(photo, rect)
    const viewBox = [
      visible.x * photo.width,
      visible.y * photo.height,
      visible.width * photo.width,
      visible.height * photo.height,
    ].join(' ')
    return { rect: overlap(rect), radius, photo, viewBox }
  }),
)
</script>

<style scoped>
svg {
  display: block;
}

.empty {
  fill: var(--grey-3);
}
</style>
