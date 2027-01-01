<template>
  <div class="groups" :class="{ 'swipe-row': swipe }" role="group" :aria-label="label">
    <button v-for="{ id, name } in groups" :key="id" :aria-pressed="id === chosen" @click="chosen = id">{{ name }}</button>
  </div>
</template>

<script setup lang="ts" generic="Id extends string">
/** The words in the bottom row of the panel. They only switch what stands above them. */
defineProps<{
  label: string
  groups: readonly { id: Id; name: string }[]
  /** For more groups than fit next to each other */
  swipe?: boolean
}>()
const chosen = defineModel<Id>({ required: true })
</script>

<style scoped>
.groups {
  flex: none;
  display: flex;
  justify-content: center;
  gap: 2px;
}

.swipe-row {
  justify-content: flex-start;
  padding: 0 8px;
}

button {
  flex: none;
  height: 44px;
  padding: 0 12px;
  border-radius: var(--radius-small);
  font-size: var(--text-group);
  font-weight: var(--medium);
}

.swipe-row button {
  padding: 0 14px;
}

button[aria-pressed='true'] {
  background: var(--grey-2);
  font-weight: var(--semibold);
}
</style>
