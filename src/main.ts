import '@fontsource-variable/hanken-grotesk/wght.css'
import './ui/tokens.css'
import './ui/base.css'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import { i18n } from './locales/i18n'

createApp(App).use(createPinia()).use(i18n).mount('#app')

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const base = import.meta.env.BASE_URL
  // Without a service worker (for example in private browsing) the app still works online.
  navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch(() => undefined)
}
