import { defineStore } from 'pinia'
import { shallowRef } from 'vue'
import { i18n } from '../locales/i18n'
import { type Collage, pictureIds } from '../model/collage'
import { addStep, allStates, type History } from '../model/history'
import { useAppStore } from '../ui/app'
import {
  cleanUp as cleanUpPhone,
  deleteCollage,
  isStorageFull,
  loadCollages,
  saveCollage,
  type StoredCollage,
} from './database'

/** A collage that was just closed, and how it was when it was opened. */
type Visit = { id: string; history: History<Collage>; opened: Collage }

/** So long the changes of the last visit can be discarded, in milliseconds. */
const DISCARD_TIME = 8000

/** The saved collages on the start screen. */
export const useLibraryStore = defineStore('library', () => {
  const app = useAppStore()
  const { t } = i18n.global

  /** Null until they are loaded for the first time. */
  const collages = shallowRef<StoredCollage[] | null>(null)

  const lastVisit = shallowRef<Visit | null>(null)
  let timer: ReturnType<typeof setTimeout> | undefined

  function offerDiscard(visit: Visit) {
    lastVisit.value = visit
    timer = setTimeout(() => {
      stopOffer()
      cleanUp()
    }, DISCARD_TIME)
  }

  /** Returns what was offered until now. */
  function stopOffer(): Visit | null {
    clearTimeout(timer)
    const visit = lastVisit.value
    lastVisit.value = null
    return visit
  }

  /** The opened state may be in no step any more, for example after many changes. It still needs its pictures. */
  function neededPictures(): string[] {
    const visit = lastVisit.value
    return visit ? [visit.opened, ...allStates(visit.history)].flatMap(pictureIds) : []
  }

  /** One more step, so that undo brings the changes back. */
  async function discardChanges() {
    const visit = stopOffer()
    if (!visit) return
    const { id, opened } = visit
    try {
      await saveCollage({ id, changedAt: Date.now(), collage: opened }, { history: addStep(visit.history, opened) })
    } catch {
      app.tell(t('messages.notDiscarded'))
    }
    await load()
    cleanUp()
  }

  async function load() {
    try {
      collages.value = await loadCollages()
    } catch {
      collages.value = []
      app.tell(t('messages.notLoaded'))
    }
  }

  async function copy({ collage }: StoredCollage) {
    try {
      // The photos are shared with the original, so a copy needs almost no space.
      await saveCollage({ id: crypto.randomUUID(), changedAt: Date.now(), collage }, { keep: neededPictures() })
    } catch (error) {
      app.tell(t(isStorageFull(error) ? 'messages.noSpaceForCopy' : 'messages.notCopied'))
    }
    await load()
    cleanUp()
  }

  async function remove({ id }: StoredCollage) {
    if (lastVisit.value?.id === id) stopOffer()
    try {
      await deleteCollage(id)
      await cleanUpPhone(neededPictures())
    } catch {
      app.tell(t('messages.notDeleted'))
    }
    await load()
  }

  /** Frees the space of steps and pictures that nothing needs any more. */
  function cleanUp() {
    // If this fails, the next start tries it again. Nothing is missing until then.
    cleanUpPhone(neededPictures()).catch(() => undefined)
  }

  return { collages, load, copy, remove, cleanUp, lastVisit, offerDiscard, stopOffer, discardChanges }
})
