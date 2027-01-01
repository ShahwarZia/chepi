<template>
  <svg :viewBox="`0 0 ${size.width} ${size.height}`" aria-hidden="true">
    <rect :width="size.width" :height="size.height" class="paper" />
    <rect v-for="(rect, index) in rects" :key="index" v-bind="rect" class="photo" />
  </svg>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { canvasSize, type Shape } from '../model/canvas'
import { type Grid, slotRects } from '../model/grid'

const { grid, shape } = defineProps<{ grid: Grid; shape: Shape }>()

// Wider lines than in a collage, otherwise they are hard to see at this size.
const SPACING = { gap: 0.05, edge: 0.05 }

const size = computed(() => canvasSize(shape))
const rects = computed(() => slotRects(grid, SPACING, size.value))
</script>

<style scoped>
svg {
  display: block;
}

.paper {
  fill: var(--paper);
}

.photo {
  fill: var(--grey-5);
}
</style>
