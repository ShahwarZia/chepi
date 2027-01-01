<template>
  <div ref="row" class="choices swipe-row">
    <template v-for="photos in MAX_PHOTOS" :key="photos">
      <span class="label" aria-hidden="true">{{ t('common.photos', photos) }}</span>
      <button
        v-for="(layout, index) in layoutsFor(photos)"
        :key="layout.id"
        :aria-label="t('layouts.optionOf', { photos: t('common.photos', photos), number: index + 1 })"
        :aria-pressed="layout.id === layoutId"
        @click="editor.chooseLayout(layout)"
      >
        <!-- Always 4:5, which fits the tile. In the shape of the collage, wide ones would get too small. -->
        <LayoutPreview :arrangement="layout.arrangement" :shape="DEFAULT_SHAPE" :spacing="SPACING" />
      </button>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { layoutsFor } from '../layouts/grids'
import LayoutPreview from '../layouts/LayoutPreview.vue'
import { DEFAULT_SHAPE } from '../model/canvas'
import { MAX_PHOTOS } from '../model/collage'
import { useEditorStore } from './editor'

/** 2 and 5 px in a tile of 56 px */
const SPACING = { gap: 2 / 56, edge: 5 / 56 }
const SIDE_PADDING = 16

defineProps<{ layoutId: string }>()
const { t } = useI18n()
const editor = useEditorStore()
const row = useTemplateRef('row')

/** Opens at the number of photos, or a little further if the current layout would not be visible. */
onMounted(() => {
  const current = row.value?.querySelector<HTMLElement>('[aria-pressed="true"]')
  if (!row.value || !current) return
  let label: Element | null = current
  while (label && !label.matches('.label')) label = label.previousElementSibling
  const { left, right } = row.value.getBoundingClientRect()
  const toLabel = (label ?? current).getBoundingClientRect().left - left - SIDE_PADDING
  const toCurrent = current.getBoundingClientRect().right - right + SIDE_PADDING
  row.value.scrollLeft = Math.max(toLabel, toCurrent)
})
</script>

<style scoped>
.choices {
  align-items: center;
  gap: 10px;
}

.label {
  flex: none;
}

button + .label {
  margin-left: 8px;
}

button {
  flex: none;
  width: 56px;
  height: 70px;
  border-radius: var(--radius-tile);
  overflow: hidden;
}

button[aria-pressed='true'] {
  box-shadow: var(--chosen);
}
</style>
