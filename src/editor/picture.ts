import { defineStore } from 'pinia'
import { computed, shallowRef, watch } from 'vue'
import type { Collage } from '../model/collage'
import { makePicture, makePictureOnPage } from '../render/makePicture'
import { useEditorStore } from './editor'

/** So long after the last change the work begins, in milliseconds. */
const DELAY = 1000

/**
 * The finished picture of the open collage. It has to be ready before the user taps the share icon,
 * because iOS opens the share menu only directly after a tap.
 */
export const usePictureStore = defineStore('picture', () => {
  const editor = useEditorStore()

  /** The collage while nothing moves and no photo is being opened. */
  const settled = computed(() => (editor.canSave && !editor.isMoving ? editor.collage : null))
  const finished = shallowRef<{ collage: Collage; file: File } | null>(null)
  const file = computed(() => (finished.value?.collage === settled.value ? (finished.value?.file ?? null) : null))

  let timer: ReturnType<typeof setTimeout> | undefined
  let work: { stop: AbortController; done: Promise<void> } | null = null

  function discard() {
    clearTimeout(timer)
    work?.stop.abort()
    work = null
    finished.value = null
  }

  function finish(collage: Collage, picture: Blob) {
    finished.value = { collage, file: new File([picture], 'chepi.jpg', { type: picture.type }) }
  }

  /** Starts the work, or returns the work that is already running. It never fails, see `file`. */
  function prepare(): Promise<void> {
    const collage = settled.value
    if (!collage || file.value) return Promise.resolve()
    if (work) return work.done
    clearTimeout(timer)
    const stop = new AbortController()
    const done = makePicture(collage, editor.unsavedPictures(), stop.signal)
      .then((picture) => {
        if (!stop.signal.aborted) finish(collage, picture)
      })
      // Without a picture, the share icon leads to the backup screen, which tries again.
      .catch(() => undefined)
      .finally(() => {
        if (work?.stop === stop) work = null
      })
    work = { stop, done }
    return done
  }

  // At once, so that an outdated picture can never be shared and no gesture has to wait for the work.
  watch(
    settled,
    (collage) => {
      discard()
      if (collage) timer = setTimeout(() => void prepare(), DELAY)
    },
    { immediate: true, flush: 'sync' },
  )

  /** For the backup screen. Returns false if there is no way to make the picture. */
  async function makeNow(): Promise<boolean> {
    await prepare()
    const collage = settled.value
    if (file.value || !collage) return file.value !== null
    try {
      const picture = await makePictureOnPage(collage, editor.loadFullPhoto)
      if (settled.value === collage) finish(collage, picture)
      return true
    } catch {
      return false
    }
  }

  return { file, makeNow }
})

export function canShare(file: File | null): file is File {
  return file !== null && 'share' in navigator && navigator.canShare?.({ files: [file] }) === true
}

/** Closing the share menu is not an error. */
export function isClosedMenu(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}
