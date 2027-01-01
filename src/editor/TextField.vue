<template>
  <div v-if="editor.writing" class="beside" @click="editor.finishWriting" />
  <!-- Always there in Text mode: iOS only opens the keyboard for a field that gets the focus during the tap. -->
  <div class="bar" :class="{ ready }">
    <textarea
      ref="field"
      rows="2"
      dir="auto"
      :aria-label="t('editor.yourText')"
      :placeholder="t('editor.yourText')"
      :tabindex="editor.writing ? 0 : -1"
      :aria-hidden="!editor.writing"
      @input="write"
      @blur="editor.finishWriting"
    />
    <button v-if="editor.writing" @click="editor.finishWriting">{{ t('editor.done') }}</button>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEditorStore } from './editor'

/** Types a text. The collage above shows it at once. */
defineProps<{
  /** The keyboard is open, and the field has its place above it. */
  ready: boolean
}>()
const { t } = useI18n()
const editor = useEditorStore()
const field = useTemplateRef('field')

watch(
  () => editor.writing,
  (writing) => {
    if (!field.value) return
    if (!writing) {
      field.value.blur()
      return
    }
    field.value.value = writing.text
    field.value.focus({ preventScroll: true })
  },
  // Directly during the tap, see above
  { flush: 'sync' },
)

function write() {
  if (field.value) editor.write(field.value.value)
}

/** The phone may close an app in the background at any time. So the text is saved before. */
function hide() {
  if (document.hidden) editor.finishWriting()
}
onMounted(() => document.addEventListener('visibilitychange', hide))
onUnmounted(() => document.removeEventListener('visibilitychange', hide))
</script>

<style scoped>
.beside {
  position: absolute;
  inset: 0;
  z-index: 1;
}

/* Until the keyboard is open, the field stands where the keyboard will not be. Otherwise iOS moves the page. */
.bar {
  position: absolute;
  top: 30%;
  left: 0;
  right: 0;
  z-index: 2;
  height: var(--text-bar);
  padding: 10px 16px;
  display: flex;
  align-items: center;
  gap: 10px;
  background: var(--grey-4);
  opacity: 0;
  pointer-events: none;
}

.bar.ready {
  top: auto;
  bottom: 0;
  opacity: 1;
  pointer-events: auto;
}

textarea {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 9px 12px;
  border: 0;
  border-radius: var(--radius-small);
  outline: none;
  resize: none;
  background: var(--grey-1);
  color: inherit;
  /* iOS zooms into fields with smaller letters. */
  font: inherit;
  -webkit-user-select: text;
  user-select: text;
}

textarea::placeholder {
  color: inherit;
  opacity: 0.5;
}

button {
  flex: none;
  height: 52px;
  padding: 0 20px;
  border-radius: var(--radius-button);
  background: var(--ink);
  color: var(--on-ink);
  font-weight: var(--semibold);
}
</style>
