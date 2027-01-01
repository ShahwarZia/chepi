<template>
  <filter :id x="-30%" y="-30%" width="160%" height="160%">
    <feGaussianBlur :stdDeviation="shadow.blur * frame.width" />
  </filter>
  <rect
    v-bind="frame"
    :y="frame.y + shadow.offset * frame.width"
    :fill="shadow.color"
    :opacity="shadow.opacity"
    :filter="`url(#${id})`"
  />
  <rect v-bind="frame" :fill="POLAROID.color" />
</template>

<script setup lang="ts">
import { useId } from 'vue'
import type { Rect } from '../model/canvas'
import { POLAROID } from '../model/polaroids'

/** The white frame of a Polaroid with its soft shadow. */
defineProps<{ frame: Rect }>()
const id = useId()
const { shadow } = POLAROID
</script>
