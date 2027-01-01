<template>
  <LayoutOptions v-if="group === 'layout'" :layout-id="collage.layoutId" />
  <ShapeOptions v-else-if="group === 'shape'" :shape="collage.shape" />
  <BorderOptions v-else-if="group === 'borders'" :collage />
  <ColorOptions
    v-else-if="group === 'color'"
    :color="collage.style.color"
    :covered="collage.style.photo !== null"
    @change="editor.changeStyle({ color: $event })"
    @preview="editor.previewStyle({ color: $event })"
  />
  <PatternOptions v-else :collage />
  <GroupRow v-model="group" :label="t('editor.frameGroups')" :groups />
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Collage } from '../model/collage'
import BorderOptions from './BorderOptions.vue'
import ColorOptions from './ColorOptions.vue'
import { useEditorStore } from './editor'
import GroupRow from './GroupRow.vue'
import LayoutOptions from './LayoutOptions.vue'
import PatternOptions from './PatternOptions.vue'
import ShapeOptions from './ShapeOptions.vue'

type Group = 'layout' | 'shape' | 'borders' | 'color' | 'pattern'

const { collage } = defineProps<{ collage: Collage }>()
const { t } = useI18n()
const editor = useEditorStore()

const groups = computed(() => {
  const all: { id: Group; name: string }[] = [
    { id: 'layout', name: t('editor.layout') },
    { id: 'shape', name: t('editor.shape') },
    { id: 'borders', name: t('editor.borders') },
    { id: 'color', name: t('editor.colour') },
    { id: 'pattern', name: t('editor.pattern') },
  ]
  // Polaroids have no lines, so only what lies behind them can be changed.
  return all.filter(({ id }) => id !== 'borders' || collage.arrangement.direction !== 'free')
})

const chosen = ref<Group>('layout')
const group = computed({
  // Undo can bring back Polaroids while the borders are open.
  get: () => (groups.value.some(({ id }) => id === chosen.value) ? chosen.value : 'layout'),
  set: (next) => (chosen.value = next),
})
</script>
