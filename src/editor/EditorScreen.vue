<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppIcon from '../ui/AppIcon.vue'
import ScreenHeader from '../ui/ScreenHeader.vue'
import CollageStage from './CollageStage.vue'
import { useEditorStore } from './editor'
import FramesTools from './FramesTools.vue'
import PicturesTools from './PicturesTools.vue'

const { t } = useI18n()
const editor = useEditorStore()
</script>

<template>
  <div v-if="editor.collage" class="screen">
    <ScreenHeader :back-label="t('editor.back')" @back="editor.close">
      <div class="steps">
        <button class="icon-button" :aria-label="t('editor.undo')" :disabled="!editor.canUndo" @click="editor.undoStep">
          <AppIcon name="undo" />
        </button>
        <button class="icon-button" :aria-label="t('editor.redo')" :disabled="!editor.canRedo" @click="editor.redoStep">
          <AppIcon name="redo" />
        </button>
      </div>
    </ScreenHeader>
    <CollageStage :collage="editor.collage" />
    <div class="modes">
      <button :aria-pressed="editor.mode === 'pictures'" @click="editor.setMode('pictures')">
        {{ t('editor.pictures') }}
      </button>
      <button :aria-pressed="editor.mode === 'frames'" @click="editor.setMode('frames')">
        {{ t('editor.frames') }}
      </button>
    </div>
    <section class="panel">
      <PicturesTools v-if="editor.mode === 'pictures'" />
      <FramesTools v-else :collage="editor.collage" />
    </section>
  </div>
</template>

<style scoped>
.screen {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.steps {
  flex: 1;
  display: flex;
  justify-content: center;
  gap: 4px;
}

.modes {
  flex: none;
  display: flex;
  background: var(--grey-3);
}

.modes button {
  flex: 1;
  height: 56px;
  font-weight: var(--semibold);
}

/* The same shade as the tools below */
.modes button[aria-pressed='true'] {
  background: var(--grey-4);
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
