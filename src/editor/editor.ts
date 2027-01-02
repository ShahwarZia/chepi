import { defineStore } from 'pinia'
import { computed, ref, shallowRef, watch } from 'vue'
import { type Layout, layoutsFor } from '../layouts/grids'
import { i18n } from '../locales/i18n'
import { canvasSize, type Shape } from '../model/canvas'
import {
  addPhoto,
  addStickerTo,
  bringSlotToFront,
  bringStickerToFront,
  type Collage,
  type CollageStyle,
  copyStickerIn,
  createCollage,
  isEmpty,
  MAX_PHOTOS,
  moveCollageHandle,
  moveCollageLine,
  movePhotoInSlot,
  movePolaroid as movePolaroidInCollage,
  moveStickerIn,
  pictureIds,
  putTextOn,
  placeWaitingPhoto,
  removePhoto,
  removeSticker,
  replacePhoto,
  setLayout,
  setShape,
  setStyle,
  slotsToFill,
  swapPhotos,
} from '../model/collage'
import { addStep, changeAllSteps, changeStepsFrom, type History, redo, startHistory, undo } from '../model/history'
import type { Line, Segment } from '../model/lines'
import type { Handle } from '../model/playful'
import type { Gesture, Photo, Point } from '../model/placement'
import type { FrameGesture } from '../model/polaroids'
import { createText, isText, recentSticker, type StickerPicture, type TextSticker } from '../model/stickers'
import { cleanText, START_TEXT, type TextContent, type TextStyle } from '../model/text'
import { NoTransparencyError } from '../photos/copies'
import { looksTheSame } from '../photos/sameCutOut'
import { openPhoto, type OpenedPhoto } from '../photos/openPhoto'
import { PictureUrls } from '../photos/PictureUrls'
import type { StickerGroup } from '../stickers/library'
import { isFontLoaded, loadFont, measureText } from '../text/fonts'
import { isStorageFull, loadImported, loadPicture, loadRecent, loadWithSteps, type NewInLists, saveCollage, type StoredCollage } from '../storage/database'
import { useLibraryStore } from '../storage/library'
import { useStickerListsStore } from '../storage/stickerLists'
import { useAppStore } from '../ui/app'

/** `slot` is null for a cut-out, which becomes a sticker, and -1 for a photo that has no place yet. */
type PhotoJob = {
  file: Blob
  slot: number | null
  /** The collage gets one more photo. */
  adds: boolean
  done: (photo: Photo) => void
}

export type Mode = 'pictures' | 'frames' | 'stickers' | 'text'

/** The open collage, its history and the photos that are still being opened. */
export const useEditorStore = defineStore('editor', () => {
  const app = useAppStore()
  const library = useLibraryStore()
  const stickerLists = useStickerListsStore()
  const { t } = i18n.global

  const history = shallowRef<History<Collage> | null>(null)
  /** The collage while a finger moves something. It becomes one step when the finger leaves. */
  const draft = shallowRef<Collage | null>(null)
  const collage = computed(() => draft.value ?? history.value?.present ?? null)
  const canUndo = computed(() => (history.value?.past.length ?? 0) > 0)
  const canRedo = computed(() => (history.value?.future.length ?? 0) > 0)

  const mode = ref<Mode>('pictures')
  // Here and not in the tools, so that they stay open while another mode is used.
  const stickerGroup = ref<StickerGroup | 'custom' | 'recent'>('recent')
  const textGroup = ref<'font' | 'color' | 'style'>('font')
  /** Shows that the dragged line has snapped to another one. */
  const guide = shallowRef<Segment | null>(null)
  const swapping = ref(false)
  // The photo, not its slot: after swap, undo or a new layout the same photo is still selected.
  const selectedPhoto = ref<string | null>(null)
  const selectedSlot = computed(() => {
    const slot = collage.value?.slots.findIndex((photo) => photo?.id === selectedPhoto.value) ?? -1
    return selectedPhoto.value === null || slot === -1 ? null : slot
  })

  /** The selected Polaroid in Frames mode. It can also be an empty one, so this is a slot. */
  const selectedFrame = ref<number | null>(null)
  const selectedStickerId = ref<string | null>(null)
  const selectedSticker = computed(
    () => collage.value?.stickers.find(({ id }) => id === selectedStickerId.value)?.id ?? null,
  )
  const selectedText = computed(() => {
    const sticker = collage.value?.stickers.find(({ id }) => id === selectedStickerId.value)
    return sticker && isText(sticker) ? sticker.picture : null
  })
  const isMoving = computed(() => draft.value !== null)

  /** How many photos were chosen at the start. Null if the user starts with a layout. */
  const chosenPhotos = ref<number | null>(null)

  /** The photo in the tray that the next tap in the collage puts there. */
  const waitingId = ref<string | null>(null)
  const selectedWaiting = computed(() => collage.value?.tray.find(({ id }) => id === waitingId.value)?.id ?? null)

  const urls = new PictureUrls()
  /** The small copies, only for the previews while the first layout is chosen. */
  const smallUrls = new PictureUrls()

  // --- Opening photos -------------------------------------------------------------------------

  const jobs = shallowRef<PhotoJob[]>([])
  const progress = ref<{ current: number; total: number } | null>(null)
  const loadingSlots = computed(() => new Set(jobs.value.map((job) => job.slot)))
  const openingSticker = computed(() => jobs.value.some((job) => job.slot === null))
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
    let opaque = false
    for (let job = jobs.value[0]; job; job = jobs.value[0]) {
      const photo = await openPhoto(job.file, job.slot === null ? 'cut-out' : 'photo').catch((error: unknown) =>
        error instanceof NoTransparencyError ? 'opaque' : null,
      )
      const known = job.slot === null && photo && photo !== 'opaque' ? await findCutOut(photo) : null
      if (visit !== thisVisit) return
      if (photo === 'opaque') {
        opaque = true
      } else if (known) {
        job.done(known)
      } else if (photo) {
        urls.add(photo.id, photo.screen)
        if (app.screen === 'layouts') smallUrls.add(photo.id, photo.small)
        unsavedPhotos.set(photo.id, photo)
        // Only the facts. The pictures themselves are stored apart from the collage.
        job.done({ id: photo.id, width: photo.width, height: photo.height })
      } else {
        failed++
      }
      jobs.value = jobs.value.slice(1)
      progress.value = { ...progress.value, current: progress.value.current + 1 }
    }
    progress.value = null
    if (failed > 0) app.tell(t('messages.notOpened', failed))
    else if (opaque) app.tell(t('messages.noTransparency'))
  }

  /** The same cut-out from an earlier import, so that it is not stored and listed twice. */
  async function findCutOut({ width, height, small }: OpenedPhoto): Promise<Photo | null> {
    try {
      const [imported, recent] = await Promise.all([loadImported(), loadRecent()])
      const used = recent.flatMap(({ picture }) => (picture.kind === 'own' ? [picture] : []))
      for (const known of [...unsavedInLists.imported, ...imported, ...used]) {
        if (known.width !== width || known.height !== height) continue
        const other = unsavedPhotos.get(known.id)?.small ?? (await loadPicture(known.id, 'small'))
        if (other && (await looksTheSame(small, other))) return known
      }
    } catch {
      // Then it is simply added once more.
    }
    return null
  }

  // --- Saving ---------------------------------------------------------------------------------

  /** Null until the user has chosen a layout. Before that there is nothing to keep. */
  let id: string | null = null
  /** An untouched empty collage is not worth keeping. */
  let worthKeeping = false
  /** The whole history, because a late photo can also change only the undone steps. */
  let savedHistory: History<Collage> | null = null
  /** The collage at the start of this visit. Null if it is new. */
  let opened: Collage | null = null
  let saving: Promise<void> = Promise.resolve()
  const unsavedPhotos = new Map<string, OpenedPhoto>()
  let unsavedInLists: NewInLists = { imported: [], recent: [] }
  const saveFailed = ref(false)
  let askedForStorage = false
  const askingToLeave = ref(false)

  const emptySlots = computed(() => collage.value?.slots.filter((photo) => !photo).length ?? 0)
  const canSave = computed(() => !progress.value && collage.value !== null && !isEmpty(collage.value))

  // Every change, undo and redo makes a new history, so no change can be forgotten.
  watch(history, () => void save(), { flush: 'sync' })

  function save(): Promise<void> {
    const state = history.value
    if (!state || id === null || state === savedHistory) return saving
    worthKeeping ||= !isEmpty(state.present)
    if (!worthKeeping) return saving
    savedHistory = state
    saving = store({ id, changedAt: Date.now(), collage: state.present }, state, visit)
    return saving
  }

  async function store(stored: StoredCollage, state: History<Collage>, thisVisit: number) {
    const photos = [...unsavedPhotos.values()]
    const inLists = unsavedInLists
    // Then a later change is already on its way and will try again with everything.
    const isOutdated = () => visit !== thisVisit || savedHistory !== state
    try {
      await saveCollage(stored, { history: state, photos, lists: inLists, isOutdated })
      if (inLists.recent.length > 0) void stickerLists.load()
      if (visit !== thisVisit) return
      for (const photo of photos) unsavedPhotos.delete(photo.id)
      unsavedInLists = {
        imported: unsavedInLists.imported.filter((sticker) => !inLists.imported.includes(sticker)),
        recent: unsavedInLists.recent.filter((sticker) => !inLists.recent.includes(sticker)),
      }
      if (savedHistory === state) saveFailed.value = false
      if (!askedForStorage) {
        // Asks the phone not to delete the collages. It may say no, and the app works anyway.
        askedForStorage = true
        navigator.storage?.persist?.().catch(() => undefined)
      }
    } catch (error) {
      if (isOutdated()) return
      savedHistory = null
      saveFailed.value = true
      app.tell(t(isStorageFull(error) ? 'messages.noSpace' : 'messages.notSaved'))
    }
  }

  /** Pictures of the open collage that are not stored yet. */
  function unsavedPictures(): Map<string, ArrayBuffer> {
    return new Map([...unsavedPhotos].map(([photoId, { full }]) => [photoId, full]))
  }

  async function loadFullPhoto(photoId: string): Promise<ArrayBuffer | undefined> {
    return unsavedPhotos.get(photoId)?.full ?? loadPicture(photoId, 'full')
  }

  // --- Starting and closing -------------------------------------------------------------------

  /** As many photos as there is room for. A message says so if that is not all of them. */
  function firstFiles(files: File[], room: number): File[] {
    const chosen = files.slice(0, Math.max(0, room))
    if (files.length > chosen.length) app.tell(t('messages.tooMany', { max: MAX_PHOTOS }, chosen.length))
    return chosen
  }

  function startWithPhotos(files: File[]) {
    const chosen = firstFiles(files, MAX_PHOTOS)
    const layout = layoutsFor(chosen.length)[0]
    if (!layout) return
    chosenPhotos.value = chosen.length
    history.value = startHistory(createCollage(layout.id, layout.arrangement))
    app.screen = 'layouts'
    void openPhotos(
      chosen.map((file, slot) => ({
        file,
        slot,
        adds: true,
        done: (photo) => changeEverywhere((state) => addPhoto(state, photo, slot)),
      })),
    )
  }

  function startWithLayout() {
    chosenPhotos.value = null
    app.screen = 'layouts'
  }

  function chooseFirstLayout({ id: layoutId, arrangement }: Layout) {
    id = crypto.randomUUID()
    history.value = startHistory(
      collage.value
        ? setLayout(collage.value, layoutId, arrangement)
        : createCollage(layoutId, arrangement),
    )
    mode.value = 'pictures'
    select(null)
    app.screen = 'editor'
    smallUrls.clear()
  }

  async function open(chosen: StoredCollage) {
    const thisVisit = ++visit
    // The steps come first: a change before they are there would replace them.
    const loaded = await loadWithSteps(chosen.id).catch(() => null)
    if (visit !== thisVisit || app.screen !== 'start') return
    library.stopOffer()
    const { stored, history: steps } = loaded ?? { stored: chosen, history: null }
    id = stored.id
    worthKeeping = true
    opened = stored.collage
    savedHistory = steps ?? startHistory(stored.collage)
    history.value = savedHistory
    mode.value = 'pictures'
    select(null)
    app.screen = 'editor'
    showPictures()
  }

  /** Steps can need pictures that were not on the screen yet. The next ones are loaded before they are needed. */
  function showPictures() {
    if (!history.value) return
    const { past, present, future } = history.value
    const load = (state: Collage | undefined, isVisible: boolean) => {
      for (const pictureId of state ? pictureIds(state) : []) if (!urls.get(pictureId)) showPicture(pictureId, isVisible)
    }
    load(present, true)
    load(past.at(-1), false)
    load(future[0], false)
  }

  /** The user already knows about these. */
  const missing = new Set<string>()

  /** Loads a stored picture. A message about a problem only helps if the picture should be on the screen. */
  function showPicture(pictureId: string, isVisible = true) {
    const thisVisit = visit
    loadPicture(pictureId, 'screen')
      .then((picture) => {
        if (visit !== thisVisit) return
        if (picture) urls.add(pictureId, picture)
        else if (isVisible && !missing.has(pictureId)) {
          missing.add(pictureId)
          app.tell(t('messages.pictureMissing'))
        }
      })
      .catch(() => isVisible && app.tell(t('messages.notLoaded')))
  }

  /** Goes back to the start screen, but only when nothing would be lost. */
  async function leave() {
    if (progress.value) {
      app.tell(t('messages.stillOpening'))
      return
    }
    endGesture()
    const thisVisit = visit
    await save()
    if (visit !== thisVisit) return
    if (saveFailed.value) {
      askingToLeave.value = true
      return
    }
    const last = { id, opened, history: history.value }
    close()
    if (last.id !== null && last.opened && last.history && last.history.present !== last.opened) {
      library.offerDiscard({ id: last.id, opened: last.opened, history: last.history })
    }
  }

  function close() {
    visit++
    id = null
    worthKeeping = false
    savedHistory = null
    opened = null
    unsavedPhotos.clear()
    unsavedInLists = { imported: [], recent: [] }
    saveFailed.value = false
    askingToLeave.value = false
    jobs.value = []
    progress.value = null
    draft.value = null
    guide.value = null
    gestureStart = null
    writing.value = null
    history.value = null
    urls.clear()
    missing.clear()
    smallUrls.clear()
    stickerGroup.value = 'recent'
    textGroup.value = 'font'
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
    const change = onceForEach(step)
    history.value = changeAllSteps(history.value, change)
    changeGesture(change)
  }

  /** Adds something to a step that exists already. Returns the changed step. */
  function changeSince(first: Collage, step: (state: Collage) => Collage): Collage {
    if (!history.value) return first
    const change = onceForEach(step)
    const isUndone = history.value.future.includes(first)
    const changed = changeStepsFrom(history.value, first, change)
    if (changed === history.value) return first
    history.value = changed
    if (!isUndone) changeGesture(change)
    return change(first)
  }

  function changeGesture(step: (state: Collage) => Collage) {
    if (draft.value) draft.value = step(draft.value)
    if (gestureStart) gestureStart = step(gestureStart)
  }

  /** The history and a gesture can hold the same state. It has to stay the same object in both. */
  function onceForEach(step: (state: Collage) => Collage): (state: Collage) => Collage {
    const results = new Map<Collage, Collage>()
    return (state) => {
      const result = results.get(state) ?? step(state)
      results.set(state, result)
      return result
    }
  }

  function travel(step: typeof undo) {
    endGesture()
    waitingId.value = null
    swapping.value = false
    const layoutId = collage.value?.layoutId
    if (history.value) history.value = step(history.value)
    showPictures()
    // Another layout may not have a frame with this number.
    if (collage.value?.layoutId !== layoutId) selectedFrame.value = null
  }

  const undoStep = () => travel(undo)
  const redoStep = () => travel(redo)

  function chooseLayout({ id, arrangement }: Layout) {
    select(null)
    change((state) => setLayout(state, id, arrangement))
  }

  function chooseShape(shape: Shape) {
    change((state) => setShape(state, shape))
  }

  /** The first photo goes into `slot`, the others into the other empty ones. All are one undo step. */
  function addPhotosFrom(files: File[], slot: number) {
    if (!collage.value) return
    const { slots, tray } = collage.value
    const opening = jobs.value.filter(({ adds }) => adds).length
    const chosen = firstFiles(files, MAX_PHOTOS - slots.filter(Boolean).length - tray.length - opening)
    if (chosen.length === 0) return
    const free = slotsToFill(collage.value, slot).filter((other) => !loadingSlots.value.has(other))
    /** The collage directly after the first photo. The others are added to the same step. */
    let step: Collage | null = null
    const add = (photo: Photo, target: number) => {
      const withPhoto = (state: Collage) => addPhoto(state, photo, target)
      if (step) {
        step = changeSince(step, withPhoto)
      } else {
        change(withPhoto)
        step = collage.value
      }
    }
    void openPhotos(
      chosen.map((file, index) => {
        const target = free[index] ?? -1
        return { file, slot: target, adds: true, done: (photo) => add(photo, target) }
      }),
    )
  }

  // --- Pictures mode --------------------------------------------------------------------------

  function setMode(next: Mode) {
    endGesture()
    select(null)
    mode.value = next
  }

  function select(slot: number | null) {
    waitingId.value = null
    swapping.value = false
    selectedFrame.value = null
    selectedStickerId.value = null
    writing.value = null
    selectedPhoto.value = slot === null ? null : (collage.value?.slots[slot]?.id ?? null)
  }

  /** A tap on a photo in the tray. A second tap on the same photo cancels. */
  function tapWaiting(photoId: string) {
    swapping.value = false
    waitingId.value = selectedWaiting.value === photoId ? null : photoId
  }

  /** A tap on a place in the collage. Returns false if the tap should add photos there. */
  function tapSlot(slot: number): boolean {
    const waiting = selectedWaiting.value
    if (waiting !== null) {
      waitingId.value = null
      change((state) => placeWaitingPhoto(state, waiting, slot))
      return true
    }
    if (mode.value === 'frames') {
      if (collage.value?.arrangement.direction !== 'free') return false
      selectedFrame.value = slot
      change((state) => bringSlotToFront(state, slot))
      return true
    }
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
    waitingId.value = null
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
    const done = (photo: Photo) => {
      if (selectedPhoto.value === oldId) selectedPhoto.value = photo.id
      change((state) => replacePhoto(state, oldId, photo))
    }
    void openPhotos([{ file, slot, adds: false, done }])
  }

  // --- Stickers mode --------------------------------------------------------------------------

  /** `at` is in fractions of the canvas. Without it, the sticker lies in the middle. */
  function addSticker(picture: StickerPicture, at?: Point) {
    // An own sticker from another collage
    if (picture.kind === 'own' && !urls.get(picture.id)) showPicture(picture.id)
    // Before the change, because that already saves the collage.
    const { imported, recent } = unsavedInLists
    unsavedInLists = { imported, recent: [...recent, recentSticker(picture, Date.now())] }
    const stickerId = crypto.randomUUID()
    change((state) => addStickerTo(state, stickerId, picture, at))
    // While it was opened, the user may have gone on to something else.
    if (mode.value === 'stickers') selectedStickerId.value = stickerId
  }

  function addOwnSticker(file: Blob, at?: Point) {
    const done = ({ id: pictureId, width, height }: Photo) => {
      const { imported, recent } = unsavedInLists
      unsavedInLists = { imported: [...imported, { id: pictureId, width, height, importedAt: Date.now() }], recent }
      addSticker({ kind: 'own', id: pictureId, width, height }, at)
    }
    void openPhotos([{ file, slot: null, adds: false, done }])
  }

  /** A tap on a sticker or a text, in any mode. Both open their own mode. */
  function tapSticker(stickerId: string) {
    const tapped = collage.value?.stickers.find(({ id }) => id === stickerId)
    if (!tapped) return
    const own = isText(tapped) ? 'text' : 'stickers'
    if (mode.value !== own) setMode(own)
    else if (own === 'text' && selectedSticker.value === stickerId) {
      startWriting(stickerId)
      return
    }
    selectedStickerId.value = stickerId
    change((state) => bringStickerToFront(state, stickerId))
  }

  function removeSelectedSticker() {
    const stickerId = selectedSticker.value
    if (stickerId !== null) change((state) => removeSticker(state, stickerId))
  }

  /** The copy is selected, so that it can be moved or copied at once. */
  function copySelectedSticker() {
    const stickerId = selectedSticker.value
    if (stickerId === null) return
    const copyId = crypto.randomUUID()
    change((state) => copyStickerIn(state, stickerId, copyId))
    selectedStickerId.value = copyId
  }

  // --- Text mode -------------------------------------------------------------------------------

  /** The text that the user types right now, as it was before. */
  const writing = shallowRef<{ sticker: TextSticker | null; id: string; text: string } | null>(null)

  /** The selected text, or null for a new one. The field gets the focus at once, see TextField. */
  function startWriting(stickerId: string | null) {
    endGesture()
    const sticker = collage.value?.stickers.filter(isText).find(({ id }) => id === stickerId) ?? null
    const textId = sticker?.id ?? crypto.randomUUID()
    selectedStickerId.value = textId
    writing.value = { sticker, id: textId, text: sticker?.picture.text ?? '' }
  }

  function withMeasure(style: TextStyle, typed: string): TextContent {
    const text = cleanText(typed)
    const { font, color, align, label } = style
    return { kind: 'text', text, font, color, align, label, ...measureText({ font, text }) }
  }

  let typed = ''

  function write(text: string) {
    typed = text
    const current = writing.value
    gestureStart ??= collage.value
    if (!current || !gestureStart) return
    const { sticker, id: textId } = current
    const content = withMeasure(sticker?.picture ?? START_TEXT, text)
    const written = sticker
      ? { ...sticker, picture: content }
      : createText(gestureStart.stickers.filter((other) => other.id !== textId), textId, content, canvasSize(gestureStart.shape))
    draft.value = putTextOn(gestureStart, written)
    if (isFontLoaded(content.font, text)) return
    void loadFont(content.font, text).then(() => {
      // Measures it again, unless the user has typed on.
      if (writing.value === current && typed === text && isFontLoaded(content.font, text)) write(text)
    })
  }

  /** Everything that was typed becomes one step. */
  function finishWriting() {
    if (!writing.value) return
    writing.value = null
    endGesture()
  }

  function withText(state: Collage, style: Partial<TextStyle>): Collage {
    const sticker = state.stickers.filter(isText).find(({ id }) => id === selectedStickerId.value)
    if (!sticker) return state
    return putTextOn(state, { ...sticker, picture: withMeasure({ ...sticker.picture, ...style }, sticker.picture.text) })
  }

  async function changeText(style: Partial<TextStyle>) {
    const stickerId = selectedStickerId.value
    // Without the font, its letters cannot be measured.
    if (style.font) await loadFont(style.font, selectedText.value?.text ?? '')
    if (selectedStickerId.value === stickerId) change((state) => withText(state, style))
  }

  function previewText(style: Partial<TextStyle>) {
    gestureStart ??= collage.value
    if (gestureStart) draft.value = withText(gestureStart, style)
  }

  // --- Gestures -------------------------------------------------------------------------------

  let gestureStart: Collage | null = null

  /** Call this at the start of a gesture and each time a finger is added or lifted. */
  function startGesture() {
    gestureStart = collage.value
  }

  function gesture(slot: number, fingers: Gesture) {
    if (gestureStart) draft.value = movePhotoInSlot(gestureStart, slot, fingers)
  }

  function beginPolaroid(slot: number) {
    waitingId.value = null
    selectedFrame.value = slot
  }

  function movePolaroid(slot: number, fingers: FrameGesture) {
    if (gestureStart) draft.value = movePolaroidInCollage(gestureStart, slot, fingers)
  }

  function beginSticker(stickerId: string) {
    selectedStickerId.value = stickerId
  }

  function moveSticker(stickerId: string, fingers: FrameGesture) {
    if (gestureStart) draft.value = moveStickerIn(gestureStart, stickerId, fingers)
  }

  function dragLine(line: Line, position: number, snapDistance: number) {
    if (!gestureStart) return
    const moved = moveCollageLine(gestureStart, line, position, snapDistance)
    draft.value = moved.collage
    guide.value = moved.guide
  }

  function dragHandle(handle: Handle, to: Point, inset: number) {
    if (gestureStart) draft.value = moveCollageHandle(gestureStart, handle, to, inset)
  }

  /** While a slider or the colour picker moves. `endGesture` makes it one step. */
  function previewStyle(style: Partial<CollageStyle>) {
    gestureStart ??= collage.value
    if (gestureStart) draft.value = setStyle(gestureStart, style)
  }

  function changeStyle(style: Partial<CollageStyle>) {
    change((state) => setStyle(state, style))
  }

  function setBackgroundPhoto(file: File) {
    void openPhotos([{ file, slot: -1, adds: false, done: (photo) => changeStyle({ photo }) }])
  }

  function endGesture() {
    gestureStart = null
    guide.value = null
    if (history.value && draft.value) history.value = addStep(history.value, draft.value)
    draft.value = null
  }

  return {
    collage,
    chosenPhotos,
    progress,
    loadingSlots,
    photoUrl: urls.get,
    smallPhotoUrl: smallUrls.get,
    startWithPhotos,
    startWithLayout,
    chooseFirstLayout,
    open,
    leave,
    close,
    askingToLeave,
    canSave,
    emptySlots,
    unsavedPictures,
    loadFullPhoto,
    chooseLayout,
    chooseShape,
    addPhotosFrom,
    canUndo,
    canRedo,
    undoStep,
    redoStep,
    mode,
    setMode,
    stickerGroup,
    textGroup,
    selectedSlot,
    select,
    tapSlot,
    selectedWaiting,
    tapWaiting,
    swapping,
    toggleSwap,
    removeSelected,
    replaceSelected,
    startGesture,
    gesture,
    isMoving,
    selectedFrame,
    beginPolaroid,
    movePolaroid,
    selectedSticker,
    openingSticker,
    addSticker,
    addOwnSticker,
    tapSticker,
    removeSelectedSticker,
    copySelectedSticker,
    selectedText,
    writing,
    startWriting,
    write,
    finishWriting,
    changeText,
    previewText,
    beginSticker,
    moveSticker,
    dragLine,
    dragHandle,
    guide,
    previewStyle,
    changeStyle,
    setBackgroundPhoto,
    endGesture,
  }
})
