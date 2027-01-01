import { defineStore } from 'pinia'
import { shallowRef } from 'vue'
import { i18n } from '../locales/i18n'
import type { ImportedSticker, RecentSticker } from '../model/stickers'
import { PictureUrls } from '../photos/PictureUrls'
import { useAppStore } from '../ui/app'
import { loadImported, loadPicture, loadRecent, removeImported, removeRecent } from './database'

/** The stickers that belong to the whole app: imported cut-outs and the last used ones, the newest first. */
export const useStickerListsStore = defineStore('stickerLists', () => {
  const app = useAppStore()
  /** Both are null until they are loaded for the first time. */
  const imported = shallowRef<ImportedSticker[] | null>(null)
  const recent = shallowRef<RecentSticker[] | null>(null)
  const urls = new PictureUrls()

  /** Call this again after something was added to the lists. */
  async function load() {
    try {
      const [newImported, newRecent] = await Promise.all([loadImported(), loadRecent()])
      const own = newRecent.flatMap(({ picture }) => (picture.kind === 'own' ? [picture] : []))
      for (const { id } of [...newImported, ...own]) {
        if (urls.get(id)) continue
        const picture = await loadPicture(id, 'small')
        if (picture) urls.add(id, picture)
      }
      imported.value = newImported
      recent.value = newRecent
    } catch {
      app.tell(i18n.global.t('messages.stickersNotLoaded'))
    }
  }

  /** The two lists are separate: a sticker that is deleted in one stays in the other. */
  async function remove(removal: Promise<void>) {
    try {
      await removal
    } catch {
      app.tell(i18n.global.t('messages.stickerNotDeleted'))
    }
    await load()
  }
  const deleteImported = (id: string) => remove(removeImported(id))
  const deleteRecent = (key: string) => remove(removeRecent(key))

  return { imported, recent, deleteImported, deleteRecent, load, url: urls.get }
})
