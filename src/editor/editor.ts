import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { type Layout, layoutsFor } from '../layouts/grids'
import { i18n } from '../locales/i18n'
import type { Shape } from '../model/canvas'
import { addPhoto, type Collage, createCollage, MAX_PHOTOS, setLayout, setShape } from '../model/collage'
import { addStep, changeAllSteps, type History, startHistory } from '../model/history'
import { openPhoto, type OpenedPhoto } from '../photos/openPhoto'
import { PictureUrls } from '../photos/PictureUrls'
import { useAppStore } from '../ui/app'

type PhotoJob = { file: File; slot: number; done: (photo: OpenedPhoto) => void }

/** The open collage, its history and the photos that are still being opened. */
export const useEditorStore = defineStore('editor', () => {
  const app = useAppStore()
  const { t } = i18n.global

  const history = shallowRef<History<Collage> | null>(null)
  const collage = computed(() => history.value?.present ?? null)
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
        done: (photo) => {
          if (history.value) history.value = changeAllSteps(history.value, (state) => addPhoto(state, photo, slot))
        },
      })),
    )
  }

  function startWithLayout() {
    chosenPhotos.value = null
    app.screen = 'layouts'
  }

  function chooseFirstLayout({ id, grid }: Layout) {
    history.value = startHistory(collage.value ? setLayout(collage.value, id, grid) : createCollage(id, grid))
    app.screen = 'editor'
  }

  function close() {
    visit++
    jobs.value = []
    progress.value = null
    history.value = null
    urls.clear()
    app.screen = 'start'
  }

  // --- Changes --------------------------------------------------------------------------------

  function change(step: (state: Collage) => Collage) {
    if (history.value) history.value = addStep(history.value, step(history.value.present))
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
  }
})
