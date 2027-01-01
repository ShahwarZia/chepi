<template>
  <!-- The content is a fixed text from icons.ts, never something a user typed. -->
  <svg
    aria-hidden="true"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="stroke"
    stroke-linecap="round"
    stroke-linejoin="round"
    v-html="ICONS[name]"
  />
</template>

<script setup lang="ts">
import { type IconName, ICONS } from './icons'

const { size = 24, stroke = 2 } = defineProps<{ name: IconName; size?: number; stroke?: number }>()
</script>
