<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import ScreenHeader from '../ui/ScreenHeader.vue'
import CollageStage from './CollageStage.vue'
import { useEditorStore } from './editor'
import FramesTools from './FramesTools.vue'

const { t } = useI18n()
const editor = useEditorStore()
</script>

<template>
  <div v-if="editor.collage" class="screen">
    <ScreenHeader :back-label="t('editor.back')" @back="editor.close" />
    <CollageStage :collage="editor.collage" />
    <section class="panel">
      <FramesTools :collage="editor.collage" />
    </section>
  </div>
</template>

<style scoped>
.screen {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.panel {
  --bottom: max(var(--safe-bottom), 16px);
  flex: none;
  height: calc(198px + var(--bottom));
  padding: 20px 16px var(--bottom);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  background: var(--grey-4);
}
</style>
