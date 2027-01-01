<template>
  <template v-if="editor.framesPanel === null">
    <div class="line">
      <p v-if="editor.progress" class="hint" role="status">{{ t('editor.opening', editor.progress) }}</p>
      <PhotoTray v-else-if="collage.tray.length > 0" :photos="collage.tray" />
      <p v-else-if="collage.arrangement.direction === 'free'" class="hint">{{ t('editor.hintPolaroids') }}</p>
      <p v-else-if="collage.slots.length > 1" class="hint">{{ t('editor.hintLines') }}</p>
    </div>
    <div class="tools">
      <button class="tool" @click="openLayouts">
        <AppIcon name="layout" :size="28" :stroke="1.8" />{{ t('editor.layout') }}
      </button>
      <button class="tool" @click="editor.framesPanel = 'shape'">
        <AppIcon name="shape" :size="28" :stroke="1.8" />{{ t('editor.shape') }}
      </button>
      <button class="tool" @click="editor.framesPanel = 'style'">
        <AppIcon name="style" :size="28" :stroke="1.8" />{{ t('editor.style') }}
      </button>
    </div>
  </template>

  <template v-else>
    <div v-if="editor.framesPanel === 'layout'" class="options swipe-row">
      <button
        v-for="(layout, index) in layouts"
        :key="layout.id"
        class="option"
        :aria-label="t('layouts.option', { number: index + 1 })"
        :aria-pressed="layout.id === collage.layoutId"
        @click="editor.chooseLayout(layout)"
      >
        <LayoutPreview class="preview" :arrangement="layout.arrangement" :shape="collage.shape" />
      </button>
    </div>
    <PhotoCountRow v-if="editor.framesPanel === 'layout'" v-model="count" />

    <div v-if="editor.framesPanel === 'shape'" class="shapes">
      <button
        v-for="shape in SHAPE_IDS"
        :key="shape"
        class="chip shape"
        :aria-pressed="shape === collage.shape"
        @click="editor.chooseShape(shape)"
      >
        <span class="outline" :style="{ aspectRatio: SHAPES[shape].join('/') }" :class="{ wide: shape === '3:2' }" />
        {{ shape }}
      </button>
    </div>

    <StyleOptions v-if="editor.framesPanel === 'style'" :collage />

    <div class="line">
      <PhotoTray v-if="collage.tray.length > 0" :photos="collage.tray" />
      <button class="main-button done" @click="editor.framesPanel = null">{{ t('common.done') }}</button>
    </div>
  </template>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { layoutsFor } from '../layouts/grids'
import LayoutPreview from '../layouts/LayoutPreview.vue'
import PhotoCountRow from '../layouts/PhotoCountRow.vue'
import { SHAPE_IDS, SHAPES } from '../model/canvas'
import type { Collage } from '../model/collage'
import AppIcon from '../ui/AppIcon.vue'
import { useEditorStore } from './editor'
import PhotoTray from './PhotoTray.vue'
import StyleOptions from './StyleOptions.vue'

const { collage } = defineProps<{ collage: Collage }>()
const { t } = useI18n()
const editor = useEditorStore()

const count = ref(1)
const layouts = computed(() => layoutsFor(count.value))

function openLayouts() {
  count.value = collage.slots.length
  editor.framesPanel = 'layout'
}
</script>

<style scoped>
.line {
  height: 44px;
  display: flex;
  align-items: center;
  gap: 10px;
}

.hint {
  flex: 1;
  align-self: flex-start;
  text-align: center;
}

.done {
  flex: none;
  margin-left: auto;
}

.options {
  gap: 10px;
}

.option {
  flex: none;
  min-width: 64px;
  height: 72px;
  padding: 6px;
  border-radius: var(--radius-small);
  display: flex;
  justify-content: center;
}

.option[aria-pressed='true'] {
  background: var(--ink);
}

.preview {
  height: 100%;
}

.shapes {
  display: flex;
}

.shape {
  flex: 1;
  height: 96px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding-bottom: 8px;
}

.outline {
  height: 44px;
  border: 2px solid currentColor;
  border-radius: var(--radius-tiny);
}

.outline.wide {
  height: auto;
  width: 44px;
}
</style>
