<template>
  <div class="tile" :class="{ deleting }">
    <button
      class="sticker"
      :aria-label="label"
      @click="emit('add')"
      @pointerdown="start"
      @pointermove="move"
      @pointerup="stop"
      @pointercancel="stop"
      @pointerleave="stop"
      @contextmenu.prevent="hold"
    >
      <img :src alt="" draggable="false" />
    </button>
    <button v-if="deleting" class="delete" :aria-label="t('editor.deleteFromList', { name: label })" @click="emit('delete')">
      <AppIcon name="close" :size="12" :stroke="3" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../ui/AppIcon.vue'
import { TAP_DISTANCE } from './screenPosition'

/** A sticker in Recent or Custom. Pressing and holding it starts deleting. */
defineProps<{ src?: string; label: string; deleting: boolean }>()
const emit = defineEmits<{ add: []; hold: []; delete: [] }>()
const { t } = useI18n()

/** As long as on the home screen of a phone, in milliseconds */
const HOLD = 500
let timer: ReturnType<typeof setTimeout> | undefined
let from = { x: 0, y: 0 }

function start({ clientX: x, clientY: y }: PointerEvent) {
  stop()
  from = { x, y }
  timer = setTimeout(hold, HOLD)
}

/** Swiping the row is not holding. */
function move({ clientX, clientY }: PointerEvent) {
  if (Math.hypot(clientX - from.x, clientY - from.y) > TAP_DISTANCE) stop()
}

function stop() {
  clearTimeout(timer)
}

/** Some phones report it themselves as "contextmenu", a little earlier or later. */
function hold() {
  stop()
  emit('hold')
}

onUnmounted(stop)
</script>

<style scoped>
.tile {
  flex: none;
  position: relative;
}

.sticker {
  width: 56px;
  height: 68px;
  display: flex;
  align-items: center;
  justify-content: center;
  /* Otherwise iOS shows its own menu for pictures. */
  -webkit-touch-callout: none;
}

img {
  width: 44px;
  height: 44px;
  object-fit: contain;
  display: block;
  pointer-events: none;
}

/* Like the home screen of a phone: only the picture moves, the button to delete it stands still. */
@media (prefers-reduced-motion: no-preference) {
  .deleting img {
    animation: wobble 0.14s ease-in-out infinite alternate;
  }

  /* Neighbours do not move together. */
  .deleting:nth-child(even) img {
    animation-duration: 0.16s;
    animation-delay: -0.08s;
  }
}

@keyframes wobble {
  from {
    transform: rotate(-4deg);
  }
  to {
    transform: rotate(4deg);
  }
}

/* Only the corner: a tap on the middle of the sticker must not delete it. */
.delete {
  position: absolute;
  top: 0;
  right: 0;
  width: 32px;
  height: 32px;
  padding: 2px 0 0 8px;
  color: var(--on-ink);
}

.delete :deep(svg) {
  display: block;
  box-sizing: content-box;
  padding: 4px;
  border: 2px solid var(--on-ink);
  border-radius: 50%;
  background: var(--ink);
}
</style>
