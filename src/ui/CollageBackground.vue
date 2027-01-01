<template>
  <svg :viewBox="`0 0 ${area.width} ${area.height}`" aria-hidden="true">
    <rect :width="area.width" :height="area.height" :fill="color" />
    <image v-if="photo" :href="photo" :width="area.width" :height="area.height" preserveAspectRatio="xMidYMid slice" />
    <path
      v-for="({ d, opacity, lineWidth }, index) in paths"
      :key="index"
      :d
      :opacity
      :fill="lineWidth === null ? second : 'none'"
      :stroke="lineWidth === null ? 'none' : second"
      :stroke-width="lineWidth ?? 0"
    />
  </svg>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Size } from '../model/canvas'
import { type Pattern, patternPaths, secondColor } from '../model/patterns'

/** A colour with a pattern, or a photo that fills the whole area. */
const { area, color, pattern } = defineProps<{
  /** In the units of the patterns */
  area: Size
  color: string
  pattern: Pattern | null
  /** The address of the photo */
  photo?: string
}>()

const paths = computed(() => (pattern ? patternPaths(pattern, area) : []))
const second = computed(() => secondColor(color))
</script>

<style scoped>
svg {
  display: block;
}
</style>
