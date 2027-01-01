<template>
  <g>
    <rect v-if="drawing.label" v-bind="frame" :rx="drawing.label.radius" :fill="drawing.label.color" />
    <text
      v-for="({ text, x, y, direction }, index) in drawing.lines"
      :key="index"
      :x
      :y
      :direction
      :text-anchor="anchor(direction)"
      :font-family="font.family"
      :font-weight="font.weight"
      :font-size="drawing.fontSize"
      :fill="content.color"
    >{{ text }}</text>
  </g>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Rect } from '../model/canvas'
import { drawText, type TextContent } from '../model/text'
import { FONTS } from './fonts'

/** A text inside the SVG of a collage. `drawTextPicture` draws the same for the saved picture. */
const { content, frame } = defineProps<{ content: TextContent; frame: Rect }>()

const drawing = computed(() => drawText(content, frame))
const font = computed(() => FONTS[content.font])

/** In SVG, a line from right to left starts at the right. */
function anchor(direction: 'ltr' | 'rtl') {
  if (content.align === 'center') return 'middle'
  return (content.align === 'left') === (direction === 'ltr') ? 'start' : 'end'
}
</script>

<style scoped>
text {
  /* Otherwise small letters stand a little differently than in the large picture. */
  text-rendering: geometricPrecision;
}
</style>
