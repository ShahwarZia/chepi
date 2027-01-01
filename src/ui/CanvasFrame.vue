<script setup lang="ts">
import { SHAPES, type Shape } from '../model/canvas'

/** As large as the space allows, in the shape of the collage. */
defineProps<{ shape: Shape }>()
</script>

<template>
  <div class="space">
    <div class="frame" :style="{ '--ratio': SHAPES[shape][0] / SHAPES[shape][1] }">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.space {
  container-type: size;
  display: flex;
  align-items: center;
  justify-content: center;
}

.frame {
  position: relative;
  width: min(100cqw, 100cqh * var(--ratio));
  aspect-ratio: var(--ratio);
}
</style>
