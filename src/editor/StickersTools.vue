<template>
  <div :key="group" class="choices swipe-row">
    <template v-if="group === 'custom'">
      <button v-if="canPaste" class="own label" :disabled="editor.openingSticker" @click="paste">
        {{ t('editor.paste') }}
      </button>
      <button class="own label" :disabled="editor.openingSticker" @click="input?.open()">
        {{ t('editor.fromPhotos') }}
      </button>
      <p v-if="imported.stickers?.length === 0" class="label">{{ t('editor.noImported') }}</p>
      <button
        v-for="(sticker, index) in imported.stickers"
        :key="sticker.id"
        class="sticker"
        :aria-label="t('editor.importedSticker', { number: index + 1 })"
        @click="editor.addImportedSticker(sticker)"
      >
        <img :src="imported.url(sticker.id)" alt="" draggable="false" />
      </button>
    </template>
    <template v-else>
      <button
        v-for="name in STICKERS[group]"
        :key="name"
        class="sticker"
        :aria-label="t(`stickers.${name}`)"
        @click="add(name)"
      >
        <img :src="stickerUrl(name)" alt="" draggable="false" />
      </button>
    </template>
  </div>
  <GroupRow v-model="group" :label="t('editor.stickerGroups')" :groups swipe />
  <PhotoInput ref="input" @pick="([file]) => file && editor.addOwnSticker(file)" />
</template>

<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import PhotoInput from '../photos/PhotoInput.vue'
import { type StickerGroup, STICKERS, stickerUrl } from '../stickers/library'
import { useImportedStore } from '../storage/imported'
import { useAppStore } from '../ui/app'
import { useEditorStore } from './editor'
import GroupRow from './GroupRow.vue'

const { t } = useI18n()
const app = useAppStore()
const editor = useEditorStore()
const imported = useImportedStore()
const input = useTemplateRef('input')
const group = ref<StickerGroup | 'custom'>('party')
const groups = [
  { id: 'custom' as const, name: t('editor.custom') },
  ...(Object.keys(STICKERS) as StickerGroup[]).map((id) => ({ id, name: t(`stickerGroups.${id}`) })),
]

onMounted(imported.load)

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
.choices {
  align-items: center;
  gap: 8px;
}

.own {
  flex: none;
  width: 72px;
  height: 68px;
  border-radius: var(--radius-small);
  background: var(--grey-2);
}

.sticker {
  flex: none;
  width: 56px;
  height: 68px;
  display: flex;
  align-items: center;
  justify-content: center;
}

img {
  width: 44px;
  height: 44px;
  object-fit: contain;
  display: block;
}
</style>
