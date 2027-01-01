<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useAppStore } from './app'

const { t } = useI18n()
const app = useAppStore()
</script>

<template>
  <div class="place" role="status">
    <div v-if="app.messages[0]" class="message">
      <p>{{ app.messages[0] }}</p>
      <button @click="app.closeMessage">{{ t('common.ok') }}</button>
    </div>
  </div>
</template>

<style scoped>
.place {
  position: absolute;
  z-index: 1;
  inset: auto 16px calc(var(--safe-bottom) + 16px);
  pointer-events: none;
}

.message {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 6px 6px 16px;
  border-radius: var(--radius-button);
  background: var(--ink);
  color: var(--on-ink);
  pointer-events: auto;
}

p {
  flex: 1;
  padding: 8px 0;
}

button {
  flex: none;
  min-width: 56px;
  height: 44px;
  font-weight: var(--semibold);
}
</style>
