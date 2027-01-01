<template>
  <StartScreen v-if="app.screen === 'start'" />
  <LayoutScreen v-else-if="app.screen === 'layouts'" />
  <SaveScreen v-else-if="app.screen === 'save'" />
  <EditorScreen v-else />
  <MessageBar />
</template>

<script setup lang="ts">
import EditorScreen from './editor/EditorScreen.vue'
import LayoutScreen from './LayoutScreen.vue'
import SaveScreen from './SaveScreen.vue'
import StartScreen from './StartScreen.vue'
import { useAppStore } from './ui/app'
import MessageBar from './ui/MessageBar.vue'

const app = useAppStore()
</script>
