<template>
  <main class="screen">
    <ScreenHeader @back="editor.close">
      <h1>{{ t('layouts.title') }}</h1>
    </ScreenHeader>
    <section v-if="editor.chosenPhotos === null" class="count">
      <p>{{ t('layouts.count') }}</p>
      <PhotoCountRow v-model="count" />
    </section>
    <section class="layouts">
      <button
        v-for="(layout, index) in layouts"
        :key="layout.id"
        :aria-label="t('layouts.option', { number: index + 1 })"
        @click="editor.chooseFirstLayout(layout)"
      >
        <CollageView
          v-if="photos"
          class="photos"
          :collage="setLayout(photos, layout.id, layout.arrangement)"
          :url="editor.smallPhotoUrl"
        />
        <LayoutPreview v-else :arrangement="layout.arrangement" :shape="DEFAULT_SHAPE" />
      </button>
    </section>
    <p v-if="editor.progress" class="progress" role="status">{{ t('editor.opening', editor.progress) }}</p>
  </main>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEditorStore } from './editor/editor'
import { layoutsFor } from './layouts/grids'
import LayoutPreview from './layouts/LayoutPreview.vue'
import PhotoCountRow from './layouts/PhotoCountRow.vue'
import { DEFAULT_SHAPE } from './model/canvas'
import { setLayout } from './model/collage'
import CollageView from './ui/CollageView.vue'
import ScreenHeader from './ui/ScreenHeader.vue'

const { t } = useI18n()
const editor = useEditorStore()

const count = ref(editor.chosenPhotos ?? 2)
/** The collage with the chosen photos, as far as they are open. Each preview shows it in another layout. */
const photos = computed(() => (editor.chosenPhotos === null ? null : editor.collage))
const layouts = computed(() => layoutsFor(count.value))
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

.count {
  flex: none;
  padding: 16px 16px 12px;
  background: var(--grey-3);
}

/* The chosen number needs to stand out from this darker area. */
.count :deep(.chip[aria-pressed='true']) {
  background: var(--grey-1);
}

.layouts {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-content: start;
  gap: 16px;
  padding: 20px 16px;
  background: var(--grey-2);
}

/* The same grey as in the previews without photos */
.photos {
  --empty: var(--grey-5);
}

.progress {
  flex: none;
  padding: 16px 16px max(var(--safe-bottom), 16px);
  background: var(--grey-4);
  text-align: center;
}
</style>
