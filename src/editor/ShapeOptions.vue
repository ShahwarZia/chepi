<template>
  <div class="choices">
    <button
      v-for="option in SHAPE_IDS"
      :key="option"
      class="label"
      :aria-pressed="option === shape"
      @click="editor.chooseShape(option)"
    >
      <span class="space"><span class="tile" :style="size(option)" /></span>
      {{ option }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { SHAPE_IDS, type Shape, SHAPES } from '../model/canvas'
import { useEditorStore } from './editor'

/** The longest side of a tile. A square is a little smaller, otherwise it looks larger than the others. */
const LONG_SIDE = 48
const SQUARE = 44

defineProps<{ shape: Shape }>()
const editor = useEditorStore()

function size(shape: Shape) {
  const [width, height] = SHAPES[shape]
  const longSide = width === height ? SQUARE : LONG_SIDE
  const scale = longSide / Math.max(width, height)
  return { width: `${Math.round(width * scale)}px`, height: `${Math.round(height * scale)}px` }
}
</script>

<style scoped>
.choices {
  display: flex;
  justify-content: center;
  /* The five places are a little wider than the space between the side paddings. */
  padding: 0 10px;
}

button {
  flex: 0 1 74px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
}

.space {
  height: 54px;
  padding: 3px;
  display: flex;
  align-items: flex-end;
}

.tile {
  border-radius: var(--radius-tiny);
  background: var(--paper);
}

button[aria-pressed='true'] .tile {
  box-shadow: var(--chosen);
}
</style>
