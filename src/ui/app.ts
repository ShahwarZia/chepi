import { defineStore } from 'pinia'
import { ref } from 'vue'

export type Screen = 'start' | 'layouts' | 'editor' | 'save'

/** What the whole app shares: the visible screen and the messages to the user. */
export const useAppStore = defineStore('app', () => {
  const screen = ref<Screen>('start')
  const messages = ref<string[]>([])

  function tell(message: string) {
    if (!messages.value.includes(message)) messages.value.push(message)
  }

  function closeMessage() {
    messages.value.shift()
  }

  return { screen, messages, tell, closeMessage }
})
