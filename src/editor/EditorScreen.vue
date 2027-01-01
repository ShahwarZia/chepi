<template>
  <!-- A file that is dropped anywhere in the editor must not replace the app. CollageStage uses it. -->
  <main v-if="editor.collage" class="screen" :class="{ writing: free }" :style="aboveKeyboard" @dragenter.prevent @dragover.prevent @drop.prevent>
    <ScreenHeader :back-label="t('editor.back')" @back="editor.leave">
      <div class="steps">
        <button class="icon-button" :aria-label="t('editor.undo')" :disabled="!editor.canUndo" @click="editor.undoStep">
          <AppIcon name="undo" />
        </button>
        <button class="icon-button" :aria-label="t('editor.redo')" :disabled="!editor.canRedo" @click="editor.redoStep">
          <AppIcon name="redo" />
        </button>
      </div>
      <!-- Keeps its place while there is nothing to share, so that undo and redo stay in the middle. -->
      <button class="icon-button" :class="{ hidden: !editor.canSave }" :aria-label="t('editor.share')" @click="askOrShare">
        <AppIcon name="share" />
      </button>
    </ScreenHeader>
    <CollageStage :collage="editor.collage" />
    <PhotoStrip v-if="editor.progress || editor.collage.tray.length > 0" :photos="editor.collage.tray" />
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
      <button :aria-pressed="editor.mode === 'text'" @click="editor.setMode('text')">
        {{ t('editor.text') }}
      </button>
    </div>
    <section class="panel">
      <PicturesTools v-if="editor.mode === 'pictures'" />
      <FramesTools v-else-if="editor.mode === 'frames'" :collage="editor.collage" />
      <StickersTools v-else-if="editor.mode === 'stickers'" />
      <TextTools v-else />
    </section>
    <TextField v-if="editor.mode === 'text'" :ready="free !== null" />
    <BottomSheet
      v-if="askingAboutEmpty"
      :title="t('editor.emptyQuestion', editor.emptySlots)"
      @close="askingAboutEmpty = false"
    >
      <button class="main" @click="share">{{ t('editor.saveAnyway') }}</button>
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
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAppStore } from '../ui/app'
import AppIcon from '../ui/AppIcon.vue'
import BottomSheet from '../ui/BottomSheet.vue'
import ScreenHeader from '../ui/ScreenHeader.vue'
import CollageStage from './CollageStage.vue'
import { useEditorStore } from './editor'
import FramesTools from './FramesTools.vue'
import PhotoStrip from './PhotoStrip.vue'
import { canShare, isClosedMenu, usePictureStore } from './picture'
import PicturesTools from './PicturesTools.vue'
import StickersTools from './StickersTools.vue'
import TextField from './TextField.vue'
import TextTools from './TextTools.vue'
import { useVisibleArea } from './useVisibleArea'

const { t } = useI18n()
const app = useAppStore()
const editor = useEditorStore()
const picture = usePictureStore()

const askingAboutEmpty = ref(false)

/** While the keyboard is open, the collage uses the space above it, so that the text is always visible. */
const free = useVisibleArea(() => editor.writing !== null)
const aboveKeyboard = computed(
  () => free.value && { height: `${free.value.height}px`, transform: `translateY(${free.value.top}px)` },
)

function askOrShare() {
  if (editor.emptySlots > 0) askingAboutEmpty.value = true
  else void share()
}

/** Nothing may come before the share menu: iOS only opens it directly after the tap. */
async function share() {
  askingAboutEmpty.value = false
  const { file } = picture
  try {
    if (canShare(file)) await navigator.share({ files: [file] })
    else app.screen = 'save'
  } catch (error) {
    if (!isClosedMenu(error)) app.screen = 'save'
  }
}
</script>

<style scoped>
.screen {
  --text-bar: 84px;
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.writing {
  padding-bottom: var(--text-bar);
}

.writing .modes,
.writing .panel {
  display: none;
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
  height: 52px;
  font-weight: var(--semibold);
}

/* The same shade as the tools below */
.modes button[aria-pressed='true'] {
  background: var(--grey-4);
}

.panel {
  flex: none;
  height: calc(148px + var(--safe-bottom));
  padding: 12px 0 var(--safe-bottom);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  background: var(--grey-4);
}
</style>
