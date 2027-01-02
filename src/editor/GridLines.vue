<template>
  <div aria-hidden="true">
    <div v-for="({ upright, style }, index) in handles" :key="index" class="handle" :class="{ upright }" :style />
    <div v-if="guide" class="guide" :class="{ upright: guide.upright }" :style="guide.style" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { canvasSize } from '../model/canvas'
import type { Collage } from '../model/collage'
import { gridLines, type Segment } from '../model/lines'
import { useEditorStore } from './editor'

/** The handles on the lines. They only show what can be moved, useLineDrag does the work. */
const { collage } = defineProps<{ collage: Collage }>()
const editor = useEditorStore()

const size = computed(() => canvasSize(collage.shape))

function place({ upright, position, start, length }: Segment) {
  const { width, height } = size.value
  const [across, along] = upright ? [width, height] : [height, width]
  const at = `${(position / across) * 100}%`
  const from = `${(start / along) * 100}%`
  const reach = `${(length / along) * 100}%`
  return upright ? { left: at, top: from, height: reach } : { top: at, left: from, width: reach }
}

const handles = computed(() => {
  const { arrangement, style } = collage
  if (arrangement.direction === 'free') return []
  return gridLines(arrangement, style, size.value).map(({ segment }) => ({
    upright: segment.upright,
    style: place(segment),
  }))
})
const guide = computed(() => editor.guide && { upright: editor.guide.upright, style: place(editor.guide) })
</script>

<style scoped>
/* Each box reaches along the whole line, the handle sits in its middle. */
.handle {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 0;
  /* Above the stickers, which are only numbered from 100 */
  z-index: 500;
  pointer-events: none;
}

.handle.upright {
  width: 0;
}

.handle::before {
  content: '';
  flex: none;
  /* A tap on a handle must not reach a sticker below it. */
  pointer-events: auto;
  width: min(60px, 70%);
  height: 12px;
  border: 2px solid var(--on-ink);
  border-radius: var(--radius-handle);
  background: var(--ink);
}

.handle.upright::before {
  width: 12px;
  height: min(60px, 70%);
}

.guide {
  position: absolute;
  height: 2px;
  margin-top: -1px;
  background: var(--ink);
  pointer-events: none;
}

.guide.upright {
  width: 2px;
  margin: 0 0 0 -1px;
}
</style>
