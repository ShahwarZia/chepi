<template>
  <main class="screen">
    <ScreenHeader :back-label="t('save.back')" @back="app.screen = 'editor'">
      <h1>{{ t('save.title') }}</h1>
    </ScreenHeader>
    <section class="picture">
      <img v-if="url" :src="url" :alt="t('save.picture')" />
    </section>
    <section class="panel">
      <p role="status">{{ text }}</p>
      <button v-if="canShare" class="share" @click="share">{{ t('save.share') }}</button>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEditorStore } from './editor/editor'
import { renderCollage } from './render/renderCollage'
import { useAppStore } from './ui/app'
import ScreenHeader from './ui/ScreenHeader.vue'

const { t } = useI18n()
const app = useAppStore()
const editor = useEditorStore()

const file = shallowRef<File | null>(null)
const url = ref<string>()
const failed = ref(false)
const canShare = computed(() => {
  const data = file.value && { files: [file.value] }
  return data !== null && 'share' in navigator && navigator.canShare?.(data) === true
})

const text = computed(() => {
  if (failed.value) return t('save.failed')
  if (!file.value) return t('save.preparing')
  return t(canShare.value ? 'save.shareOrHold' : 'save.hold')
})

let left = false
onMounted(async () => {
  if (!editor.collage) return
  try {
    // Ready before the user taps Share: iOS opens the share menu only directly after a tap.
    const picture = await renderCollage(editor.collage, editor.loadFullPhoto)
    if (left) return
    file.value = new File([picture], 'chepi.jpg', { type: picture.type })
    url.value = URL.createObjectURL(file.value)
  } catch {
    failed.value = true
  }
})
onUnmounted(() => {
  left = true
  if (url.value) URL.revokeObjectURL(url.value)
})

async function share() {
  if (!file.value) return
  try {
    await navigator.share({ files: [file.value] })
  } catch (error) {
    // Closing the share menu is not a problem.
    if (!(error instanceof DOMException && error.name === 'AbortError')) app.tell(t('messages.notShared'))
  }
}
</script>

<style scoped>
.screen {
  height: 100%;
  display: flex;
  flex-direction: column;
}

h1 {
  font-size: var(--text-large);
  font-weight: var(--semibold);
}

.picture {
  flex: 1;
  min-height: 0;
  padding: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--grey-2);
}

img {
  max-width: 100%;
  max-height: 100%;
  /* Pressing and holding must open the menu of the phone. */
  -webkit-touch-callout: default;
  -webkit-user-select: auto;
  user-select: auto;
}

.panel {
  --bottom: max(var(--safe-bottom), 16px);
  flex: none;
  min-height: calc(134px + var(--bottom));
  padding: 20px 16px var(--bottom);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 20px;
  background: var(--grey-4);
  text-align: center;
}

.share {
  height: 64px;
  border-radius: var(--radius-button);
  background: var(--ink);
  color: var(--on-ink);
  font-weight: var(--semibold);
}
</style>
