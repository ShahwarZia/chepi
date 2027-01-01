<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import PhotoInput from '../photos/PhotoInput.vue'
import AppIcon from '../ui/AppIcon.vue'
import { useEditorStore } from './editor'

const { t } = useI18n()
const editor = useEditorStore()
const input = useTemplateRef('input')

const hint = computed(() => {
  if (editor.progress) return t('editor.opening', editor.progress)
  if (editor.swapping) return t('editor.hintSwap')
  return t(editor.selectedSlot === null ? 'editor.hintSelect' : 'editor.hintMove')
})
</script>

<template>
  <p role="status">{{ hint }}</p>
  <div v-if="editor.selectedSlot !== null" class="tools">
    <button class="tool" @click="input?.open()">
      <AppIcon name="photo" :size="28" :stroke="1.8" />{{ t('editor.replace') }}
    </button>
    <button
      v-if="(editor.collage?.slots.length ?? 0) > 1"
      class="tool"
      :aria-pressed="editor.swapping"
      @click="editor.toggleSwap"
    >
      <AppIcon name="swap" :size="28" :stroke="1.8" />{{ t('editor.swap') }}
    </button>
    <button class="tool" @click="editor.removeSelected">
      <AppIcon name="remove" :size="28" :stroke="1.8" />{{ t('editor.remove') }}
    </button>
  </div>
  <PhotoInput ref="input" @pick="([file]) => file && editor.replaceSelected(file)" />
</template>

<style scoped>
p {
  text-align: center;
}

.tool[aria-pressed='true'] {
  background: var(--ink);
  color: var(--on-ink);
}
</style>
