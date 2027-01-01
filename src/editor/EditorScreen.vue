<template>
  <main v-if="editor.collage" class="screen">
    <ScreenHeader :back-label="t('editor.back')" @back="editor.leave">
      <div class="steps">
        <button class="icon-button" :aria-label="t('editor.undo')" :disabled="!editor.canUndo" @click="editor.undoStep">
          <AppIcon name="undo" />
        </button>
        <button class="icon-button" :aria-label="t('editor.redo')" :disabled="!editor.canRedo" @click="editor.redoStep">
          <AppIcon name="redo" />
        </button>
      </div>
      <!-- The placeholder keeps undo and redo in their place while there is nothing to save. -->
      <button class="main-button" :class="{ hidden: !editor.canSave }" @click="save">
        {{ t('editor.save') }}
      </button>
    </ScreenHeader>
    <CollageStage :collage="editor.collage" />
    <div class="modes" role="group" :aria-label="t('editor.modes')">
      <button :aria-pressed="editor.mode === 'pictures'" @click="editor.setMode('pictures')">
        {{ t('editor.pictures') }}
      </button>
      <button :aria-pressed="editor.mode === 'frames'" @click="editor.setMode('frames')">
        {{ t('editor.frames') }}
      </button>
      <button :aria-pressed="editor.mode === 'stickers'" @click="editor.setMode('stickers')">
        {{ t('editor.stickers') }}
      </button>
    </div>
    <section class="panel">
      <PicturesTools v-if="editor.mode === 'pictures'" />
      <FramesTools v-else-if="editor.mode === 'frames'" :collage="editor.collage" />
      <StickersTools v-else />
    </section>
    <BottomSheet
      v-if="askingAboutEmpty"
      :title="t('editor.emptyQuestion', editor.emptySlots)"
      @close="askingAboutEmpty = false"
    >
      <button class="main" @click="app.screen = 'save'">{{ t('editor.saveAnyway') }}</button>
      <button @click="askingAboutEmpty = false">{{ t('editor.goBack') }}</button>
    </BottomSheet>
    <BottomSheet
      v-if="editor.askingToLeave"
      :title="t('editor.leaveQuestion')"
      @close="editor.askingToLeave = false"
    >
      <button class="main" @click="editor.askingToLeave = false">{{ t('editor.stay') }}</button>
      <button @click="editor.close">{{ t('editor.leave') }}</button>
    </BottomSheet>
  </main>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAppStore } from '../ui/app'
import AppIcon from '../ui/AppIcon.vue'
import BottomSheet from '../ui/BottomSheet.vue'
import ScreenHeader from '../ui/ScreenHeader.vue'
import CollageStage from './CollageStage.vue'
import { useEditorStore } from './editor'
import FramesTools from './FramesTools.vue'
import PicturesTools from './PicturesTools.vue'
import StickersTools from './StickersTools.vue'

const { t } = useI18n()
const app = useAppStore()
const editor = useEditorStore()

const askingAboutEmpty = ref(false)

function save() {
  if (editor.emptySlots > 0) askingAboutEmpty.value = true
  else app.screen = 'save'
}
</script>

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

.hidden {
  visibility: hidden;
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
