<template>
  <div :key="group" class="library swipe-row">
    <button v-for="name in STICKERS[group]" :key="name" :aria-label="t(`stickers.${name}`)" @click="add(name)">
      <img :src="stickerUrl(name)" alt="" draggable="false" />
    </button>
  </div>
  <div class="groups" role="group" :aria-label="t('editor.stickers')">
    <button v-for="(_, id) in STICKERS" :key="id" class="chip" :aria-pressed="id === group" @click="group = id">
      {{ t(`stickerGroups.${id}`) }}
    </button>
  </div>
  <div class="own">
    <button v-if="canPaste" :disabled="editor.openingSticker" @click="paste">{{ t('editor.pasteCutOut') }}</button>
    <button :disabled="editor.openingSticker" @click="input?.open()">{{ t('editor.fromPhotos') }}</button>
  </div>
  <PhotoInput ref="input" @pick="([file]) => file && editor.addOwnSticker(file)" />
</template>

<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import PhotoInput from '../photos/PhotoInput.vue'
import { type StickerGroup, STICKERS, stickerUrl } from '../stickers/library'
import { useAppStore } from '../ui/app'
import { useEditorStore } from './editor'

const { t } = useI18n()
const app = useAppStore()
const editor = useEditorStore()
const input = useTemplateRef('input')
const group = ref<StickerGroup>('party')

const canPaste = typeof navigator.clipboard?.read === 'function'

function add(name: string) {
  editor.addSticker({ kind: 'library', name })
}

async function paste() {
  try {
    // Directly in the tap, otherwise the phone does not allow it.
    const items = await navigator.clipboard.read()
    const item = items.find(({ types }) => types.includes('image/png'))
    if (item) editor.addOwnSticker(await item.getType('image/png'))
    else app.tell(t('messages.noCutOut'))
  } catch {
    app.tell(t('messages.notPasted'))
  }
}
</script>

<style scoped>
.library {
  flex: none;
  /* Up to the edges of the screen, so that it shows that there is more */
  margin: -4px -16px 0;
  padding: 0 16px;
  gap: 6px;
}

.library button {
  flex: none;
  width: calc((100% - 5 * 6px) / 6);
  height: 52px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.library img {
  width: 44px;
  height: 44px;
  display: block;
}

.groups {
  display: flex;
  justify-content: space-between;
}

/* Five groups have to fit next to each other. */
.groups .chip {
  padding: 0 11px;
}

.own {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: 10px;
}

.own button {
  height: 52px;
  border-radius: var(--radius-medium);
  background: var(--grey-3);
  font-weight: var(--medium);
}
</style>
