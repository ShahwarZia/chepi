<template>
  <article :class="{ large }">
    <button class="open" :aria-label="`${name}, ${t('common.photos', photos.length)}`" @click="emit('open')">
      <CanvasFrame v-if="large" :shape="stored.collage.shape" class="space">
        <CollageView :collage="stored.collage" :url="urls.get" />
      </CanvasFrame>
      <CollageView v-else class="picture" :collage="stored.collage" :url="urls.get" />
    </button>
    <div class="text">
      <span class="name">{{ name }}</span>
      <span v-if="large">{{ t('common.photos', photos.length) }}</span>
      <button class="icon-button" :aria-label="t('start.menu', { name })" @click="emit('menu')">
        <AppIcon name="more" :stroke="2.6" />
      </button>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed, onUnmounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { photosOf, pictureIds } from './model/collage'
import { dayOf } from './model/day'
import { PictureUrls } from './photos/PictureUrls'
import { loadPicture, type StoredCollage } from './storage/database'
import AppIcon from './ui/AppIcon.vue'
import CanvasFrame from './ui/CanvasFrame.vue'
import CollageView from './ui/CollageView.vue'

const { stored, large } = defineProps<{ stored: StoredCollage; large?: boolean }>()
const emit = defineEmits<{ open: []; menu: [] }>()
const { t } = useI18n()

const photos = computed(() => photosOf(stored.collage))
const name = computed(() => {
  const day = dayOf(stored.changedAt, Date.now())
  if (day === 'today') return t('start.today')
  if (day === 'yesterday') return t('start.yesterday')
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' }).format(stored.changedAt)
})

const urls = new PictureUrls()
watch(
  () => pictureIds(stored.collage),
  (ids) => {
    for (const id of ids) {
      loadPicture(id, large ? 'screen' : 'small')
        .then((jpeg) => jpeg && urls.add(id, jpeg))
        // The place stays grey. Opening the collage shows whether something is wrong.
        .catch(() => undefined)
    }
  },
  { immediate: true },
)
onUnmounted(() => urls.clear())
</script>

<style scoped>
article {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.picture {
  height: 136px;
  /* Safari does not work out the width of the card from the height and the ratio. */
  width: calc(136px * var(--ratio));
}

.text {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 22px;
}

.name {
  font-weight: var(--medium);
}

/* Large enough for a finger without making the row of text higher */
.icon-button {
  margin: -11px -10px -11px 0;
}

.large {
  flex: 1;
  min-height: 260px;
  gap: 22px;
  padding: 20px 16px;
  background: var(--grey-2);
}

.large .open {
  flex: 1;
  min-height: 0;
}

.large .space {
  height: 100%;
}

.large .text {
  height: 24px;
}

.large .name {
  flex: 1;
  font-size: var(--text-large);
  font-weight: var(--semibold);
}
</style>
