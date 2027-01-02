<template>
  <div class="screen">
    <header>
      <h1>{{ t('start.title') }}</h1>
    </header>
    <main>
      <template v-if="latest">
        <CollageCard :key="latest.id" large :stored="latest" @open="editor.open(latest)" @menu="openMenu(latest)" />
        <section v-if="others.length > 0" class="others swipe-row">
          <CollageCard
            v-for="stored in others"
            :key="stored.id"
            :stored
            @open="editor.open(stored)"
            @menu="openMenu(stored)"
          />
        </section>
      </template>
      <section v-else-if="library.collages" class="empty">
        <p class="empty-title">{{ t('start.emptyTitle') }}</p>
        <p>{{ t('start.emptyText') }}</p>
      </section>
    </main>
    <footer>
      <div v-if="library.lastVisit" class="saved" role="status">
        <p>{{ t('start.saved') }}</p>
        <button @click="library.discardChanges">{{ t('start.discard') }}</button>
      </div>
      <button class="pick main" @click="input?.open()">
        <AppIcon name="photo" :size="26" :stroke="1.8" />{{ t('start.pickPhotos') }}
      </button>
      <button class="pick" @click="editor.startWithLayout">
        <AppIcon name="layout" :size="26" :stroke="1.8" />{{ t('start.pickLayout') }}
      </button>
    </footer>
    <PhotoInput ref="input" multiple @pick="editor.startWithPhotos" />

    <BottomSheet v-if="chosen && !deleting" :title="t('start.menuTitle')" @close="chosen = null">
      <button @click="copy">{{ t('start.copy') }}</button>
      <button @click="deleting = true">{{ t('start.delete') }}</button>
    </BottomSheet>
    <BottomSheet v-if="chosen && deleting" :title="t('start.deleteQuestion')" @close="chosen = null">
      <button class="main" @click="remove">{{ t('start.delete') }}</button>
      <button @click="chosen = null">{{ t('start.keep') }}</button>
    </BottomSheet>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import CollageCard from './CollageCard.vue'
import { useEditorStore } from './editor/editor'
import PhotoInput from './photos/PhotoInput.vue'
import type { StoredCollage } from './storage/database'
import { useLibraryStore } from './storage/library'
import AppIcon from './ui/AppIcon.vue'
import BottomSheet from './ui/BottomSheet.vue'

const { t } = useI18n()
const editor = useEditorStore()
const library = useLibraryStore()
const input = useTemplateRef('input')

const latest = computed(() => library.collages?.[0])
const others = computed(() => library.collages?.slice(1) ?? [])

/** The collage whose menu is open, and whether the menu already asks about deleting it. */
const chosen = shallowRef<StoredCollage | null>(null)
const deleting = shallowRef(false)

function openMenu(stored: StoredCollage) {
  chosen.value = stored
  deleting.value = false
}

function copy() {
  if (chosen.value) void library.copy(chosen.value)
  chosen.value = null
}

function remove() {
  if (chosen.value) void library.remove(chosen.value)
  chosen.value = null
}

onMounted(async () => {
  await library.load()
  library.cleanUp()
})
// The pictures that are then no longer needed go with the next start of this screen.
onUnmounted(library.stopOffer)
</script>

<style scoped>
.screen {
  height: 100%;
  display: flex;
  flex-direction: column;
}

header {
  flex: none;
  padding: calc(var(--safe-top) + 11px) 16px 15px;
  background: var(--grey-1);
}

h1 {
  font-size: var(--text-title);
  font-weight: var(--semibold);
  line-height: var(--line-title);
}

main {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  background: var(--grey-2);
}

.others {
  flex: none;
  height: 212px;
  gap: 14px;
  padding: 20px 16px 0;
  background: var(--grey-3);
}

.empty {
  flex: 1;
  padding: 20px 48px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  text-align: center;
}

.empty-title {
  font-size: var(--text-large);
  font-weight: var(--semibold);
}

footer {
  flex: none;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  /* The design keeps 40 px below the buttons, 6 more than the home indicator needs. */
  padding: 24px 16px calc(max(var(--safe-bottom), 10px) + 6px);
  background: var(--grey-4);
}

/* In a row of its own, so that it covers nothing */
.saved {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: -12px 0 2px;
}

.saved button {
  height: 44px;
  padding: 0 16px;
  border-radius: var(--radius-small);
  background: var(--grey-2);
  font-weight: var(--semibold);
}

.pick {
  height: 64px;
  padding: 0 12px;
  border-radius: var(--radius-button);
  background: var(--grey-3);
  font-weight: var(--semibold);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.pick.main {
  background: var(--ink);
  color: var(--on-ink);
}
</style>
