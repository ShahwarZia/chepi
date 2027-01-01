<template>
  <div class="setting">
    <div v-if="part === 'color'" class="colors">
      <button
        v-for="{ name, value } in COLORS"
        :key="value"
        class="color"
        :aria-label="t(name)"
        :aria-pressed="value === collage.style.color"
        @click="editor.changeStyle({ color: value })"
      >
        <span :style="{ background: value }" />
      </button>
      <label class="color" :class="{ chosen: isOwnColor }">
        <span class="own" />
        <input
          type="color"
          :aria-label="t('colors.own')"
          :value="collage.style.color"
          @input="editor.previewStyle({ color: valueOf($event) })"
          @change="editor.endGesture"
        />
      </label>
    </div>
    <input
      v-else
      :key="part"
      class="slider"
      type="range"
      min="0"
      :max="part === 'corners' ? MAX_CORNERS * 1000 : MAX_SPACING * 1000"
      step="1"
      :aria-label="t(PARTS[part])"
      :aria-valuetext="t('style.percent', { value: Math.round(collage.style[part] * 1000) / 10 })"
      :value="Math.round(collage.style[part] * 1000)"
      @input="editor.previewStyle({ [part]: Number(valueOf($event)) / 1000 })"
      @change="editor.endGesture"
    />
  </div>
  <div v-if="!isFree" class="parts" role="group" :aria-label="t('editor.style')">
    <button v-for="(name, id) in PARTS" :key="id" class="chip" :aria-pressed="id === part" @click="part = id">
      {{ t(name) }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Collage } from '../model/collage'
import { useEditorStore } from './editor'
import { COLORS, MAX_CORNERS, MAX_SPACING } from './styleOptions'

const PARTS = {
  gap: 'style.space',
  edge: 'style.edge',
  corners: 'style.corners',
  color: 'style.color',
} as const

const { collage } = defineProps<{ collage: Collage }>()
const { t } = useI18n()
const editor = useEditorStore()

const isFree = computed(() => collage.arrangement.direction === 'free')
// Polaroids have no lines, so only the colour behind them can be changed.
const part = ref<keyof typeof PARTS>(isFree.value ? 'color' : 'gap')
const isOwnColor = computed(() => COLORS.every(({ value }) => value !== collage.style.color))

// Some phones report the end of the colour picker late or never.
onUnmounted(() => editor.endGesture())

function valueOf(event: Event): string {
  return event.target instanceof HTMLInputElement ? event.target.value : ''
}
</script>

<style scoped>
.setting {
  height: 72px;
  display: flex;
  align-items: center;
}

.parts,
.colors {
  width: 100%;
  display: flex;
}

.chip {
  flex: 1;
}

.color {
  position: relative;
  flex: 1;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.color span {
  width: 30px;
  height: 30px;
  /* One of the colours is the same as the area behind it. */
  border: 2px solid var(--grey-5);
  border-radius: 50%;
}

.color[aria-pressed='true'] span,
.color.chosen span {
  outline: 2px solid var(--ink);
  outline-offset: 2px;
}

.own {
  background: conic-gradient(var(--rainbow));
}

/* The real field lies invisible on top, so that the tap opens the picker of the phone. */
.color input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
}

.color:focus-within {
  border-radius: var(--radius-small);
}

.slider {
  width: 100%;
  height: 44px;
  margin: 0;
  appearance: none;
  background: transparent;
  touch-action: none;
}

.slider::-webkit-slider-runnable-track {
  height: 4px;
  border-radius: 2px;
  background: var(--ink);
}

.slider::-webkit-slider-thumb {
  appearance: none;
  width: 28px;
  height: 28px;
  margin-top: -12px;
  border: 2px solid var(--on-ink);
  border-radius: 50%;
  background: var(--ink);
}
</style>
