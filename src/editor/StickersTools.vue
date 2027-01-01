<template>
  <div :key="group" class="choices swipe-row">
    <template v-if="group === 'recent'">
      <p v-if="recent?.length === 0" class="label none">{{ t('editor.noRecent') }}</p>
      <button
        v-for="({ key, picture }, index) in recent"
        :key="key"
        class="sticker"
        :aria-label="
          picture.kind === 'own'
            ? t('editor.importedSticker', { number: index + 1 })
            : t(`stickers.${picture.name}`)
        "
        @click="editor.addSticker(picture)"
      >
        <img :src="picture.kind === 'own' ? lists.url(picture.id) : stickerUrl(picture.name)" alt="" draggable="false" />
      </button>
    </template>
    <template v-else-if="group === 'custom'">
      <button v-if="canPaste" class="own label" :disabled="editor.openingSticker" @click="paste">
        {{ t('editor.paste') }}
      </button>
      <button class="own label" :disabled="editor.openingSticker" @click="input?.open()">
        {{ t('editor.fromPhotos') }}
      </button>
      <p v-if="lists.imported?.length === 0" class="label">{{ t('editor.noImported') }}</p>
      <button
        v-for="({ id, width, height }, index) in lists.imported"
        :key="id"
        class="sticker"
        :aria-label="t('editor.importedSticker', { number: index + 1 })"
        @click="editor.addSticker({ kind: 'own', id, width, height })"
      >
        <img :src="lists.url(id)" alt="" draggable="false" />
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
import { onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { MAX_RECENT, type RecentSticker } from '../model/stickers'
import PhotoInput from '../photos/PhotoInput.vue'
import { type StickerGroup, STICKERS, stickerUrl } from '../stickers/library'
import { useStickerListsStore } from '../storage/stickerLists'
import { useAppStore } from '../ui/app'
import { useEditorStore } from './editor'
import GroupRow from './GroupRow.vue'

const { t } = useI18n()
const app = useAppStore()
const editor = useEditorStore()
const lists = useStickerListsStore()
const input = useTemplateRef('input')
const group = ref<StickerGroup | 'custom' | 'recent'>('recent')
const groups = [
  { id: 'recent' as const, name: t('editor.recent') },
  { id: 'custom' as const, name: t('editor.custom') },
  ...(Object.keys(STICKERS) as StickerGroup[]).map((id) => ({ id, name: t(`stickerGroups.${id}`) })),
]

onMounted(lists.load)

/**
 * The stickers in Recent as they stand there. While the group is open they keep their places. Otherwise
 * a tap would move the sticker, and a second tap at the same place would hit another one.
 */
const recent = shallowRef<RecentSticker[] | null>(null)
watch(group, () => (recent.value = lists.recent), { immediate: true })
watch(
  () => lists.recent,
  (latest) => {
    const shown = recent.value ?? []
    const added = latest?.filter(({ key }) => shown.every((other) => other.key !== key)) ?? []
    recent.value = [...added, ...shown].slice(0, MAX_RECENT)
  },
)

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

.none {
  flex: 1;
  text-align: center;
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
