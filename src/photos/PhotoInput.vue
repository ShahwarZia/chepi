<script setup lang="ts">
import { useTemplateRef } from 'vue'

defineProps<{ multiple?: boolean }>()
const emit = defineEmits<{ pick: [files: File[]] }>()

const input = useTemplateRef('input')

/** Call this directly in a tap, otherwise the phone does not open the photos. */
function open() {
  input.value?.click()
}

function pick() {
  const files = [...(input.value?.files ?? [])]
  // Without this, choosing the same photo again would do nothing.
  if (input.value) input.value.value = ''
  if (files.length > 0) emit('pick', files)
}

defineExpose({ open })
</script>

<template>
  <input ref="input" type="file" accept="image/*" :multiple hidden @change="pick" />
</template>
