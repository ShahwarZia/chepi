import { defineStore } from 'pinia'
import { shallowRef } from 'vue'
import { i18n } from '../locales/i18n'
import type { ImportedSticker } from '../model/stickers'
import { PictureUrls } from '../photos/PictureUrls'
import { useAppStore } from '../ui/app'
import { loadImported, loadPicture } from './database'

/** The imported cut-outs of the whole app, the newest first. */
export const useImportedStore = defineStore('imported', () => {
  const app = useAppStore()
  /** Null until they are loaded for the first time. */
  const stickers = shallowRef<ImportedSticker[] | null>(null)
  const urls = new PictureUrls()

  /** Call this again after a cut-out was stored. */
  async function load() {
    try {
      const found = await loadImported()
      for (const { id } of found) {
        if (urls.get(id)) continue
        const picture = await loadPicture(id, 'small')
        if (picture) urls.add(id, picture)
      }
      stickers.value = found
    } catch {
      app.tell(i18n.global.t('messages.stickersNotLoaded'))
    }
  }

  return { stickers, load, url: urls.get }
})
