<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEditorStore } from './editor/editor'
import PhotoInput from './photos/PhotoInput.vue'
import AppIcon from './ui/AppIcon.vue'

const { t } = useI18n()
const editor = useEditorStore()
const input = useTemplateRef('input')
</script>

<template>
  <div class="screen">
    <header>
      <h1>{{ t('start.title') }}</h1>
    </header>
    <section class="empty">
      <p class="empty-title">{{ t('start.emptyTitle') }}</p>
      <p>{{ t('start.emptyText') }}</p>
    </section>
    <footer>
      <button class="pick main" @click="input?.open()">
        <AppIcon name="photo" :size="26" :stroke="1.8" />{{ t('start.pickPhotos') }}
      </button>
      <button class="pick" @click="editor.startWithLayout">
        <AppIcon name="layout" :size="26" :stroke="1.8" />{{ t('start.pickLayout') }}
      </button>
    </footer>
    <PhotoInput ref="input" multiple @pick="editor.startWithPhotos" />
  </div>
</template>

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

.empty {
  flex: 1;
  padding: 20px 48px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  background: var(--grey-2);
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
