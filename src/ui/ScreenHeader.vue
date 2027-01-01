<template>
  <header>
    <button class="icon-button" :aria-label="backLabel ?? t('common.back')" @click="emit('back')">
      <AppIcon name="back" />
    </button>
    <slot />
  </header>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'

defineProps<{ backLabel?: string }>()
const emit = defineEmits<{ back: [] }>()
const { t } = useI18n()
</script>

<style scoped>
header {
  flex: none;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: calc(var(--safe-top) + 3px) 16px 10px 8px;
  background: var(--grey-1);
}
</style>
