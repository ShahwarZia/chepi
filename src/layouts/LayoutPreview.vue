<template>
  <svg :viewBox="`0 0 ${size.width} ${size.height}`" aria-hidden="true">
    <rect :width="size.width" :height="size.height" :class="isFree ? 'table' : 'paper'" />
    <g
      v-for="({ frame, photo, angle, outline }, index) in places"
      :key="index"
      :transform="`rotate(${angle} ${centerOf(frame).x} ${centerOf(frame).y})`"
    >
      <PolaroidPaper v-if="isFree" :frame />
      <path v-if="outline" :d="pathOf(outline)" fill-rule="evenodd" class="photo" />
      <rect v-else v-bind="photo" class="photo" />
    </g>
  </svg>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { canvasSize, type Shape } from '../model/canvas'
import { arrange, type Arrangement } from '../model/collage'
import type { GridSpacing } from '../model/grid'
import { pathOf } from '../model/outline'
import { centerOf } from '../model/polaroids'
import PolaroidPaper from '../ui/PolaroidPaper.vue'

// Wider lines than in a collage, otherwise they are hard to see at this size.
const {
  arrangement,
  shape,
  spacing = { gap: 0.05, edge: 0.05 },
} = defineProps<{ arrangement: Arrangement; shape: Shape; spacing?: GridSpacing }>()

const size = computed(() => canvasSize(shape))
const places = computed(() => arrange(arrangement, spacing, size.value))
const isFree = computed(() => arrangement.direction === 'free')
</script>

<style scoped>
svg {
  display: block;
}

.paper {
  fill: var(--paper);
}

/* White frames need something darker behind them. */
.table {
  fill: var(--grey-1);
}

.photo {
  fill: var(--grey-5);
}
</style>
