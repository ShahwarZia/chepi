<template>
  <div class="choices swipe-row">
    <button
      v-for="option in [null, ...PATTERNS]"
      :key="option ?? 'none'"
      :aria-label="option ? t(`patterns.${option}`) : t('patterns.none')"
      :aria-pressed="!collage.style.photo && option === collage.style.pattern"
      @click="editor.changeStyle({ pattern: option })"
    >
      <CollageBackground :area="TILE" :color="collage.style.color" :paths="option ? TILES[option] : []" />
    </button>
    <button
      class="photo"
      :aria-label="t('patterns.photo')"
      :aria-pressed="collage.style.photo !== null"
      @click="input?.open()"
    >
      <img v-if="photo" :src="photo" alt="" draggable="false" />
      <AppIcon v-else name="photo" :size="28" :stroke="1.8" />
    </button>
  </div>
  <PhotoInput ref="input" @pick="([file]) => file && editor.setBackgroundPhoto(file)" />
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Collage } from '../model/collage'
import { type Pattern, PATTERNS, patternPaths, type PatternPath } from '../model/patterns'
import PhotoInput from '../photos/PhotoInput.vue'
import AppIcon from '../ui/AppIcon.vue'
import CollageBackground from '../ui/CollageBackground.vue'
import { useEditorStore } from './editor'

/** One unit of a pattern is one pixel here. */
const TILE = { width: 56, height: 56 }
const TILES = Object.fromEntries(PATTERNS.map((name) => [name, patternPaths(name, TILE)])) as Record<Pattern, PatternPath[]>

const { collage } = defineProps<{ collage: Collage }>()
const { t } = useI18n()
const editor = useEditorStore()
const input = useTemplateRef('input')

const photo = computed(() => collage.style.photo && editor.photoUrl(collage.style.photo.id))
</script>

<style scoped>
.choices {
  align-items: center;
  gap: 10px;
}

button {
  flex: none;
  width: 56px;
  height: 56px;
  border-radius: var(--radius-small);
  overflow: hidden;
}

button[aria-pressed='true'] {
  box-shadow: var(--chosen);
}

.photo {
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--grey-2);
}

img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
