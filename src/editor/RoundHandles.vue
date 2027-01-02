<template>
  <div aria-hidden="true">
    <div v-for="({ x, y }, index) in handles" :key="index" class="round-handle" :style="{ left: x, top: y }" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { canvasSize } from '../model/canvas'
import { type Collage, isPlayful } from '../model/collage'
import { playfulHandles } from '../model/playful'
import { HANDLE_INSET } from './screenPosition'

/** The handles of Centre, Slanted and Wheel. They only show what can be moved, useFrameDrag does the work. */
const { collage, unit } = defineProps<{
  collage: Collage
  /** How many units of the canvas one pixel is */
  unit: number
}>()

const handles = computed(() => {
  const { arrangement, style, shape } = collage
  if (!isPlayful(arrangement)) return []
  const canvas = canvasSize(shape)
  return playfulHandles(arrangement, style, canvas, HANDLE_INSET * unit).map(({ at }) => ({
    x: `${(at.x / canvas.width) * 100}%`,
    y: `${(at.y / canvas.height) * 100}%`,
  }))
})
</script>

<style scoped>
/* As large as a finger. A tap on a handle must not reach a sticker below it. */
.round-handle {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin: -22px 0 0 -22px;
  border-radius: 50%;
  /* Above the stickers, which are only numbered from 100 */
  z-index: 500;
}

/* The ring lies around the 26 px. */
.round-handle::before {
  content: '';
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--ink);
  box-shadow: 0 0 0 2.5px var(--on-ink);
}
</style>
