<template>
  <div class="choices">
    <label v-for="({ name, max }, part) in PARTS" :key="part" class="label">
      {{ t(name) }}
      <input
        type="range"
        min="0"
        :max="max * 1000"
        step="1"
        :aria-valuetext="t('style.percent', { value: Math.round(collage.style[part] * 1000) / 10 })"
        :value="Math.round(collage.style[part] * 1000)"
        @input="editor.previewStyle({ [part]: Number(valueOf($event)) / 1000 })"
        @change="editor.endGesture"
      />
    </label>
  </div>
</template>

<script setup lang="ts">
import { onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Collage } from '../model/collage'
import { useEditorStore } from './editor'
import { MAX_CORNERS, MAX_SPACING, valueOf } from './styleOptions'

const PARTS = {
  gap: { name: 'style.between', max: MAX_SPACING },
  edge: { name: 'style.outside', max: MAX_SPACING },
  corners: { name: 'style.corners', max: MAX_CORNERS },
} as const

defineProps<{ collage: Collage }>()
const { t } = useI18n()
const editor = useEditorStore()

onUnmounted(() => editor.endGesture())
</script>

<style scoped>
.choices {
  display: flex;
  gap: 20px;
  padding-top: 10px;
}

.label {
  flex: 1;
  min-width: 0;
  text-align: center;
}

input {
  display: block;
  width: 100%;
  height: 44px;
  margin: -4px 0 0;
  appearance: none;
  background: transparent;
  touch-action: none;
}

input::-webkit-slider-runnable-track {
  height: 4px;
  border-radius: 2px;
  background: var(--ink);
}

input::-webkit-slider-thumb {
  appearance: none;
  width: 26px;
  height: 26px;
  margin-top: -11px;
  border: 2px solid var(--ink);
  border-radius: 50%;
  background: var(--paper);
}
</style>
