<template>
  <div class="choices">
    <button
      v-for="{ name, value } in COLORS"
      :key="value"
      class="color"
      :aria-label="t(name)"
      :aria-pressed="!covered && value === color"
      @click="emit('change', value)"
    >
      <span :style="{ background: value }" />
    </button>
    <label class="color" :class="{ chosen: isOwnColor }">
      <span class="own" />
      <input
        type="color"
        :aria-label="t('colors.own')"
        :value="color"
        @input="emit('preview', valueOf($event))"
        @change="editor.endGesture"
      />
    </label>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEditorStore } from './editor'
import { COLORS, valueOf } from './styleOptions'

const { color, covered } = defineProps<{
  color: string
  /** A photo lies on the colour, so none is chosen. */
  covered?: boolean
}>()
/** `preview` comes while the colour picker moves. */
const emit = defineEmits<{ change: [color: string]; preview: [color: string] }>()
const { t } = useI18n()
const editor = useEditorStore()

const isOwnColor = computed(() => !covered && COLORS.every(({ value }) => value !== color))

// Some phones report the end of the colour picker late or never.
onUnmounted(() => editor.endGesture())
</script>

<style scoped>
.choices {
  display: flex;
  justify-content: center;
  /* The places for the fingers are a little wider than the circles. */
  padding: 0 14px;
}

.color {
  position: relative;
  flex: 0 1 40px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.color span {
  flex: none;
  width: 34px;
  height: 34px;
  /* One of the colours is the same as the area behind it. */
  border: 2px solid var(--grey-5);
  border-radius: 50%;
}

.color[aria-pressed='true'] span,
.color.chosen span {
  box-shadow: var(--chosen);
}

.own {
  background: conic-gradient(var(--rainbow)) border-box;
}

/* The real field lies invisible on top, so that the tap opens the picker of the phone. */
.color input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
}

.color:focus-within {
  border-radius: var(--radius-small);
}
</style>
