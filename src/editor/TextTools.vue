<template>
  <button v-if="!text" class="add" @click="editor.startWriting(null)">{{ t('editor.addText') }}</button>
  <template v-else>
    <div v-if="group === 'font'" class="choices swipe-row">
      <button
        v-for="id in FONT_IDS"
        :key="id"
        class="font"
        :style="{ fontFamily: FONTS[id].family, fontWeight: FONTS[id].weight }"
        :aria-label="t(`fonts.${id}`)"
        :aria-pressed="id === text.font"
        @click="editor.changeText({ font: id })"
      >
        <!-- Only shows the font. A screen reader says its name. -->
        Aa
      </button>
    </div>
    <ColorOptions
      v-else-if="group === 'color'"
      :color="text.color"
      @change="editor.changeText({ color: $event })"
      @preview="editor.previewText({ color: $event })"
    />
    <div v-else class="choices">
      <button
        v-for="{ align, name, icon } in ALIGNS"
        :key="align"
        class="align"
        :aria-label="t(name)"
        :aria-pressed="align === text.align"
        @click="editor.changeText({ align })"
      >
        <AppIcon :name="icon" />
      </button>
      <button class="with-label label" :aria-pressed="text.label" @click="editor.changeText({ label: !text.label })">
        {{ t('editor.label') }}
      </button>
    </div>
    <GroupRow v-model="group" :label="t('editor.textGroups')" :groups />
  </template>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { FONT_IDS } from '../model/text'
import { FONTS } from '../text/fonts'
import AppIcon from '../ui/AppIcon.vue'
import ColorOptions from './ColorOptions.vue'
import { useEditorStore } from './editor'
import GroupRow from './GroupRow.vue'

const ALIGNS = [
  { align: 'left', name: 'editor.alignLeft', icon: 'alignLeft' },
  { align: 'center', name: 'editor.alignCenter', icon: 'alignCenter' },
  { align: 'right', name: 'editor.alignRight', icon: 'alignRight' },
] as const

const { t } = useI18n()
const editor = useEditorStore()
const text = computed(() => editor.selectedText)
const group = ref<'font' | 'color' | 'style'>('font')
const groups = [
  { id: 'font', name: t('editor.font') },
  { id: 'color', name: t('editor.colour') },
  { id: 'style', name: t('editor.style') },
] as const
</script>

<style scoped>
.add {
  /* In the middle of the whole panel */
  margin: auto;
  height: 52px;
  padding: 0 28px;
  border-radius: var(--radius-button);
  background: var(--ink);
  color: var(--on-ink);
  font-weight: var(--semibold);
}

.choices {
  display: flex;
  align-items: center;
  gap: 10px;
}

.choices:not(.swipe-row) {
  justify-content: center;
}

.font,
.align,
.with-label {
  flex: none;
  width: 72px;
  height: 60px;
  border-radius: var(--radius-small);
  background: var(--grey-2);
}

.font {
  font-size: var(--text-sample);
  line-height: 1;
}

.align {
  width: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
}

button[aria-pressed='true'] {
  box-shadow: var(--chosen);
}
</style>
