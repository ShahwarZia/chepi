<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'

/** A question or a small menu above the screen. Tapping next to it closes it. */
defineProps<{ title: string }>()
const emit = defineEmits<{ close: [] }>()

const dialog = useTemplateRef('dialog')
onMounted(() => dialog.value?.showModal())
</script>

<template>
  <dialog ref="dialog" :aria-label="title" @cancel.prevent="emit('close')" @click.self="emit('close')">
    <div class="sheet">
      <h2>{{ title }}</h2>
      <slot />
    </div>
  </dialog>
</template>

<style scoped>
dialog {
  width: 100%;
  max-width: var(--phone-width);
  margin: auto auto 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
}

dialog::backdrop {
  background: var(--backdrop);
}

.sheet {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 20px 16px max(var(--safe-bottom), 16px);
  background: var(--grey-4);
}

h2 {
  margin: 0 0 6px;
  font-size: var(--text-large);
  font-weight: var(--semibold);
  text-align: center;
}

.sheet :slotted(button) {
  height: 52px;
  border-radius: var(--radius-button);
  background: var(--grey-3);
  font-weight: var(--semibold);
}

.sheet :slotted(button.main) {
  background: var(--ink);
  color: var(--on-ink);
}
</style>
