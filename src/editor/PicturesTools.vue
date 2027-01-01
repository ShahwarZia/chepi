<template>
  <div v-if="editor.selectedSlot !== null" class="selected">
    <div class="choices">
      <button class="label" @click="input?.open()">
        <span><AppIcon name="photo" :size="28" :stroke="1.8" /></span>{{ t('editor.replace') }}
      </button>
      <button
        v-if="(editor.collage?.slots.length ?? 0) > 1"
        class="label"
        :aria-pressed="editor.swapping"
        @click="editor.toggleSwap"
      >
        <span><AppIcon name="swap" :size="28" :stroke="1.8" /></span>{{ t('editor.swap') }}
      </button>
      <button class="label" @click="editor.removeSelected">
        <span><AppIcon name="remove" :size="28" :stroke="1.8" /></span>{{ t('editor.remove') }}
      </button>
    </div>
    <p class="hint" role="status">{{ editor.swapping ? t('editor.hintSwap') : '' }}</p>
  </div>
  <div v-else class="nothing">
    <p>{{ t('editor.hintSelect') }}</p>
    <p>{{ t('editor.hintMove') }}</p>
  </div>
  <PhotoInput ref="input" @pick="([file]) => file && editor.replaceSelected(file)" />
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import PhotoInput from '../photos/PhotoInput.vue'
import AppIcon from '../ui/AppIcon.vue'
import { useEditorStore } from './editor'

const { t } = useI18n()
const editor = useEditorStore()
const input = useTemplateRef('input')
</script>

<style scoped>
.choices {
  display: flex;
  justify-content: center;
  gap: 28px;
}

/* As wide as the circle. A longer label reaches evenly over both sides. */
button {
  width: 56px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  white-space: nowrap;
}

button span {
  flex: none;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: var(--grey-2);
  display: flex;
  align-items: center;
  justify-content: center;
}

button[aria-pressed='true'] span {
  box-shadow: var(--chosen);
}

.selected,
.nothing {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  text-align: center;
}

.selected {
  position: relative;
}

/* Only there while swapping. It lies in the free space, so that the buttons do not move. */
.hint {
  position: absolute;
  inset: auto 0 0;
}
</style>
