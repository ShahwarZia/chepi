import { defineStore } from 'pinia'
import { shallowRef } from 'vue'
import { i18n } from '../locales/i18n'
import { completeCollage } from '../model/collage'
import { useAppStore } from '../ui/app'
import {
  deleteCollage,
  deleteUnusedPictures,
  isStorageFull,
  loadCollages,
  saveCollage,
  type StoredCollage,
} from './database'

/** The saved collages on the start screen. */
export const useLibraryStore = defineStore('library', () => {
  const app = useAppStore()
  const { t } = i18n.global

  /** Null until they are loaded for the first time. */
  const collages = shallowRef<StoredCollage[] | null>(null)

  async function load() {
    try {
      collages.value = (await loadCollages()).map((stored) => ({
        ...stored,
        collage: completeCollage(stored.collage),
      }))
    } catch {
      collages.value = []
      app.tell(t('messages.notLoaded'))
    }
  }

  async function copy({ collage }: StoredCollage) {
    try {
      // The photos are shared with the original, so a copy needs almost no space.
      await saveCollage({ id: crypto.randomUUID(), changedAt: Date.now(), collage }, [])
    } catch (error) {
      app.tell(t(isStorageFull(error) ? 'messages.noSpaceForCopy' : 'messages.notCopied'))
    }
    await load()
  }

  async function remove({ id }: StoredCollage) {
    try {
      await deleteCollage(id)
      await deleteUnusedPictures()
    } catch {
      app.tell(t('messages.notDeleted'))
    }
    await load()
  }

  /** Photos that were removed from a collage stay until it is closed. This frees their space. */
  function cleanUp() {
    // If this fails, the next start tries it again. Nothing is missing until then.
    deleteUnusedPictures().catch(() => undefined)
  }

  return { collages, load, copy, remove, cleanUp }
})
