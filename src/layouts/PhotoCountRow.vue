<template>
  <div class="row" role="group" :aria-label="t('layouts.count')">
    <button
      v-for="number in MAX_PHOTOS"
      :key="number"
      class="chip"
      :aria-label="t('common.photos', number)"
      :aria-pressed="number === count"
      @click="count = number"
    >
      {{ number }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MAX_PHOTOS } from '../model/collage'

const count = defineModel<number>({ required: true })
const { t } = useI18n()
</script>

<style scoped>
.row {
  display: flex;
}

.chip {
  flex: 1;
}
</style>
