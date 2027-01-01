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
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { canShare as canShareFile, isClosedMenu, usePictureStore } from './editor/picture'
import { useAppStore } from './ui/app'
import ScreenHeader from './ui/ScreenHeader.vue'

/** The backup for when the share icon could not open the share menu directly. */
const { t } = useI18n()
const app = useAppStore()
const picture = usePictureStore()

const url = ref<string>()
const failed = ref(false)
const canShare = computed(() => canShareFile(picture.file))

const text = computed(() => {
  if (failed.value) return t('save.failed')
  if (!picture.file) return t('save.preparing')
  return t(canShare.value ? 'save.shareOrHold' : 'save.hold')
})

function freeUrl() {
  if (url.value) URL.revokeObjectURL(url.value)
}

watch(
  () => picture.file,
  (file) => {
    freeUrl()
    url.value = file ? URL.createObjectURL(file) : undefined
  },
  { immediate: true },
)
onMounted(async () => {
  failed.value = !(await picture.makeNow())
})
onUnmounted(freeUrl)

async function share() {
  if (!picture.file) return
  try {
    await navigator.share({ files: [picture.file] })
  } catch (error) {
    if (!isClosedMenu(error)) app.tell(t('messages.notShared'))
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
