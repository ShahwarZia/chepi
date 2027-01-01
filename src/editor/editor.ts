import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { type Layout, layoutsFor } from '../layouts/grids'
import { i18n } from '../locales/i18n'
import type { Shape } from '../model/canvas'
import {
  addPhoto,
  type Collage,
  createCollage,
  MAX_PHOTOS,
  movePhotoInSlot,
  removePhoto,
  replacePhoto,
  setLayout,
  setShape,
  swapPhotos,
} from '../model/collage'
import { addStep, changeAllSteps, type History, redo, startHistory, undo } from '../model/history'
import type { Gesture } from '../model/placement'
import { openPhoto, type OpenedPhoto } from '../photos/openPhoto'
import { PictureUrls } from '../photos/PictureUrls'
import { useAppStore } from '../ui/app'

type PhotoJob = { file: File; slot: number; done: (photo: OpenedPhoto) => void }

export type Mode = 'pictures' | 'frames'

/** The open collage, its history and the photos that are still being opened. */
export const useEditorStore = defineStore('editor', () => {
  const app = useAppStore()
  const { t } = i18n.global

  const history = shallowRef<History<Collage> | null>(null)
  /** The collage while fingers move a photo. It becomes one step when they leave the screen. */
  const draft = shallowRef<Collage | null>(null)
  const collage = computed(() => draft.value ?? history.value?.present ?? null)
  const canUndo = computed(() => (history.value?.past.length ?? 0) > 0)
  const canRedo = computed(() => (history.value?.future.length ?? 0) > 0)

  const mode = ref<Mode>('pictures')
  const swapping = ref(false)
  // The photo, not its slot: after swap, undo or a new layout the same photo is still selected.
  const selectedPhoto = ref<string | null>(null)
  const selectedSlot = computed(() => {
    const slot = collage.value?.slots.findIndex((photo) => photo?.id === selectedPhoto.value) ?? -1
    return selectedPhoto.value === null || slot === -1 ? null : slot
  })

  /** How many photos were chosen at the start. Null if the user starts with a layout. */
  const chosenPhotos = ref<number | null>(null)

  const urls = new PictureUrls()

  // --- Opening photos -------------------------------------------------------------------------

  const jobs = shallowRef<PhotoJob[]>([])
  const progress = ref<{ current: number; total: number } | null>(null)
  const loadingSlots = computed(() => new Set(jobs.value.map((job) => job.slot)))
  /** Photos that are still being opened belong to the collage that was open back then. */
  let visit = 0

  async function openPhotos(added: PhotoJob[]) {
    jobs.value = [...jobs.value, ...added]
    if (progress.value) {
      progress.value = { ...progress.value, total: progress.value.total + added.length }
      return
    }
    progress.value = { current: 1, total: added.length }
    const thisVisit = visit
    let failed = 0
    for (let job = jobs.value[0]; job; job = jobs.value[0]) {
      const photo = await openPhoto(job.file).catch(() => null)
      if (visit !== thisVisit) return
      if (photo) {
        urls.add(photo.id, photo.screen)
        job.done(photo)
      } else {
        failed++
      }
      jobs.value = jobs.value.slice(1)
      progress.value = { ...progress.value, current: progress.value.current + 1 }
    }
    progress.value = null
    if (failed > 0) app.tell(t('messages.notOpened', failed))
  }

  // --- Starting and closing -------------------------------------------------------------------

  function startWithPhotos(files: File[]) {
    const chosen = files.slice(0, MAX_PHOTOS)
    if (files.length > MAX_PHOTOS) app.tell(t('messages.tooMany', { max: MAX_PHOTOS }))
    const layout = layoutsFor(chosen.length)[0]
    if (!layout) return
    chosenPhotos.value = chosen.length
    history.value = startHistory(createCollage(layout.id, layout.grid))
    app.screen = 'layouts'
    void openPhotos(
      chosen.map((file, slot) => ({
        file,
        slot,
        done: (photo) => changeEverywhere((state) => addPhoto(state, photo, slot)),
      })),
    )
  }

  function startWithLayout() {
    chosenPhotos.value = null
    app.screen = 'layouts'
  }

  function chooseFirstLayout({ id, grid }: Layout) {
    history.value = startHistory(collage.value ? setLayout(collage.value, id, grid) : createCollage(id, grid))
    mode.value = 'pictures'
    select(null)
    app.screen = 'editor'
  }

  function close() {
    visit++
    jobs.value = []
    progress.value = null
    draft.value = null
    gestureStart = null
    history.value = null
    urls.clear()
    app.screen = 'start'
  }

  // --- Changes --------------------------------------------------------------------------------

  function change(step: (state: Collage) => Collage) {
    endGesture()
    if (history.value) history.value = addStep(history.value, step(history.value.present))
  }

  /** For photos that belong to the collage from the start. Undo must not take them away. */
  function changeEverywhere(step: (state: Collage) => Collage) {
    if (!history.value) return
    history.value = changeAllSteps(history.value, step)
    if (draft.value) draft.value = step(draft.value)
    if (gestureStart) gestureStart = step(gestureStart)
  }

  function undoStep() {
    endGesture()
    swapping.value = false
    if (history.value) history.value = undo(history.value)
  }

  function redoStep() {
    endGesture()
    swapping.value = false
    if (history.value) history.value = redo(history.value)
  }

  function chooseLayout({ id, grid }: Layout) {
    change((state) => setLayout(state, id, grid))
  }

  function chooseShape(shape: Shape) {
    change((state) => setShape(state, shape))
  }

  function addPhotoFrom(file: File, slot: number) {
    void openPhotos([{ file, slot, done: (photo) => change((state) => addPhoto(state, photo, slot)) }])
  }

  // --- Pictures mode --------------------------------------------------------------------------

  function setMode(next: Mode) {
    endGesture()
    select(null)
    mode.value = next
  }

  function select(slot: number | null) {
    swapping.value = false
    selectedPhoto.value = slot === null ? null : (collage.value?.slots[slot]?.id ?? null)
  }

  /** A tap on a place in the collage. Returns false if the place is empty and needs a photo. */
  function tapSlot(slot: number): boolean {
    const from = selectedSlot.value
    if (swapping.value && from !== null) {
      swapping.value = false
      change((state) => swapPhotos(state, from, slot))
      return true
    }
    select(slot)
    return selectedPhoto.value !== null
  }

  function toggleSwap() {
    swapping.value = !swapping.value
  }

  function removeSelected() {
    const slot = selectedSlot.value
    if (slot === null) return
    select(null)
    change((state) => removePhoto(state, slot))
  }

  function replaceSelected(file: File) {
    const slot = selectedSlot.value
    const oldId = selectedPhoto.value
    if (slot === null || oldId === null) return
    swapping.value = false
    const done = (photo: OpenedPhoto) => {
      if (selectedPhoto.value === oldId) selectedPhoto.value = photo.id
      change((state) => replacePhoto(state, oldId, photo))
    }
    void openPhotos([{ file, slot, done }])
  }

  let gestureStart: Collage | null = null

  /** Call this at the start of a gesture and each time a finger is added or lifted. */
  function startGesture() {
    gestureStart = collage.value
  }

  function gesture(slot: number, fingers: Gesture) {
    if (gestureStart) draft.value = movePhotoInSlot(gestureStart, slot, fingers)
  }

  function endGesture() {
    gestureStart = null
    if (history.value && draft.value) history.value = addStep(history.value, draft.value)
    draft.value = null
  }

  return {
    collage,
    chosenPhotos,
    progress,
    loadingSlots,
    photoUrl: urls.get,
    startWithPhotos,
    startWithLayout,
    chooseFirstLayout,
    close,
    chooseLayout,
    chooseShape,
    addPhotoFrom,
    canUndo,
    canRedo,
    undoStep,
    redoStep,
    mode,
    setMode,
    selectedSlot,
    select,
    tapSlot,
    swapping,
    toggleSwap,
    removeSelected,
    replaceSelected,
    startGesture,
    gesture,
    endGesture,
  }
})
