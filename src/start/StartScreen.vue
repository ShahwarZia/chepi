<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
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
    <footer></footer>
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
  min-height: calc(var(--safe-bottom) + 94px);
  padding: 24px 16px 0;
  background: var(--grey-4);
}
</style>
