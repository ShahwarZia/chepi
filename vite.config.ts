import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

declare const process: { env: Record<string, string | undefined> }

const base = process.env.BASE_PATH ?? '/'
const isPreview = base.endsWith('/preview/')
const appName = isPreview ? 'Chepi preview' : 'Chepi'
process.env.VITE_APP_NAME = appName

const escapedBase = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export default defineConfig({
  base,
  // A temporary page for testing the stickers on an iPhone. It is never part of the real app.
  build: { rolldownOptions: { input: isPreview ? ['index.html', 'sticker-test/index.html'] : 'index.html' } },
  plugins: [
    vue(),
    VitePWA({
      // The new version waits until the app is closed and is used at the next start.
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: base,
        name: appName,
        short_name: appName,
        lang: 'en',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f1f0ee',
        theme_color: '#f1f0ee',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        cacheId: `chepi:${base}`,
        globPatterns: ['**/*.{html,js,css,woff2,svg,png}'],
        globIgnores: ['sticker-test/**'],
        navigateFallback: `${base}index.html`,
        // The real app and the preview share one web address. Each leaves the other alone.
        navigateFallbackDenylist: [new RegExp(`^${escapedBase}(preview|sticker-test)/`)],
        // Workbox finds old caches by looking for the scope inside the cache name. The scope of
        // the real app is also part of the preview's cache name, so it would delete that cache.
        cleanupOutdatedCaches: false,
        skipWaiting: false,
        clientsClaim: true,
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts'],
  },
})
