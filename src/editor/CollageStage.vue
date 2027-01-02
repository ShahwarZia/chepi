<template>
  <div class="stage" v-on="gestures.on" @drop="drop" @click="editor.select(null)" @click.capture="gestures.clickCapture">
    <CanvasFrame :shape="collage.shape" class="space">
      <CollageView :collage :url="editor.photoUrl" />
      <template v-if="!movesStickers || editor.selectedWaiting !== null">
        <template v-for="({ photo, frameStyle, photoStyle, outline }, slot) in places" :key="slot">
          <div v-if="!photo && editor.loadingSlots.has(slot) && !sortsPolaroids" class="slot" :style="frameStyle">
            <span class="photo loading" :style="photoStyle" />
          </div>
          <button
            v-else-if="!photo || editor.mode === 'pictures' || editor.selectedWaiting !== null || canMovePolaroids"
            class="slot"
            :style="frameStyle"
            :aria-label="labelOfPlace(slot)"
            :aria-pressed="photo || sortsPolaroids ? slot === editor.selectedSlot || slot === editor.selectedFrame : undefined"
            @click.stop="tap(slot)"
          >
            <span class="photo" :class="{ selected: !outline && slot === editor.selectedSlot, loading: !photo && editor.loadingSlots.has(slot) }" :style="photoStyle">
              <AppIcon v-if="!photo && !canMovePolaroids" name="plus" :size="28" :style="outline?.sign" />
            </span>
            <svg v-if="outline && slot === editor.selectedSlot" class="selection" :viewBox="outline.viewBox" preserveAspectRatio="none" aria-hidden="true">
              <path :d="outline.path" />
              <path :d="outline.path" />
            </svg>
          </button>
        </template>
      </template>
      <template v-if="canTapStickers">
        <button
          v-for="{ id, label, style } in stickers"
          :key="id"
          class="slot sticker"
          :style
          :aria-label="label"
          :aria-pressed="id === editor.selectedSticker"
          @click.stop="editor.tapSticker(id)"
        />
      </template>
      <GridLines v-if="canMoveHandles" :collage />
      <RoundHandles v-if="canMoveHandles" :collage :unit />
      <SelectionFrame
        v-if="selectedPolaroid"
        v-bind="selectedPolaroid"
        :shape="collage.shape"
        :area="area.frame"
        :unit
        @move="editor.selectedFrame !== null && editor.movePolaroid(editor.selectedFrame, $event)"
      />
      <SelectionFrame
        v-if="selectedSticker && !editor.writing"
        v-bind="selectedSticker"
        :shape="collage.shape"
        :area="area.frame"
        :unit
        light
        :buttons
        @move="editor.selectedSticker !== null && editor.moveSticker(editor.selectedSticker, $event)"
        @press="press"
      />
      <div ref="frame" class="measure" />
    </CanvasFrame>
    <PhotoInput ref="input" multiple @click.stop @pick="editor.addPhotosFrom($event, slotToFill)" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { canvasSize, type Rect } from '../model/canvas'
import { type Collage, collagePlaces, cornerRadius, drawOrder, slotAt, stickerAt, stickerPlaces } from '../model/collage'
import type { Point } from '../model/placement'
import { type Outline, pathOf, signPoint } from '../model/outline'
import type { Place } from '../model/polaroids'
import type { Sticker } from '../model/stickers'
import PhotoInput from '../photos/PhotoInput.vue'
import AppIcon from '../ui/AppIcon.vue'
import CanvasFrame from '../ui/CanvasFrame.vue'
import CollageView from '../ui/CollageView.vue'
import { useEditorStore } from './editor'
import GridLines from './GridLines.vue'
import RoundHandles from './RoundHandles.vue'
import { toCanvas, unitsPerPixel } from './screenPosition'
import SelectionFrame from './SelectionFrame.vue'
import { useFingers } from './useFingers'
import { useFrameDrag } from './useFrameDrag'

const { collage } = defineProps<{ collage: Collage }>()
const { t } = useI18n()
const editor = useEditorStore()

/** The place of a rectangle inside a larger one, in percent. */
function inside(rect: Rect, outer: Rect) {
  return {
    left: `${((rect.x - outer.x) / outer.width) * 100}%`,
    top: `${((rect.y - outer.y) / outer.height) * 100}%`,
    width: `${(rect.width / outer.width) * 100}%`,
    height: `${(rect.height / outer.height) * 100}%`,
  }
}

function onCanvas({ frame, angle }: Place) {
  const canvas = { x: 0, y: 0, ...canvasSize(collage.shape) }
  return { ...inside(frame, canvas), transform: `rotate(${angle}deg)` }
}

/** So much room the plus of an empty place needs around it, in pixels. */
const SIGN_ROOM = 20

/** What a place needs that is no rectangle: a cut-off button, a line around it, and a plus that is inside it. */
function outlineParts(outline: Outline, box: Rect, isEmpty: boolean) {
  const percent = ({ x, y }: Point) =>
    `${(((x - box.x) / box.width) * 100).toFixed(3)}% ${(((y - box.y) / box.height) * 100).toFixed(3)}%`
  // One single line through all parts. It goes back to the first one the same way, so that this does not show.
  const points = outline.flatMap((line) => [...line, line[0]!, outline[0]![0]!])
  const sign = isEmpty ? signPoint(outline, SIGN_ROOM * unit.value) : null
  return {
    clipPath: `polygon(evenodd, ${points.length > 0 ? points.map(percent).join(', ') : '0 0, 0 0, 0 0'})`,
    path: pathOf(outline),
    viewBox: `${box.x} ${box.y} ${box.width} ${box.height}`,
    sign: sign && {
      position: 'absolute' as const,
      left: `${((sign.x - box.x) / box.width) * 100}%`,
      top: `${((sign.y - box.y) / box.height) * 100}%`,
      transform: 'translate(-50%, -50%)',
    },
  }
}

const places = computed(() => {
  const order = drawOrder(collage)
  return collagePlaces(collage).map((place, slot) => {
    const { frame, photo } = place
    const radius = cornerRadius(collage, photo)
    const outline = place.outline ? outlineParts(place.outline, frame, !collage.slots[slot]) : null
    return {
      photo: collage.slots[slot] ?? null,
      // Not the order of the elements: moving an element would end the gesture that started on it.
      frameStyle: { ...onCanvas(place), zIndex: order.indexOf(slot), clipPath: outline?.clipPath },
      outline,
      photoStyle: {
        ...inside(photo, frame),
        borderRadius: `${(radius / photo.width) * 100}% / ${(radius / photo.height) * 100}%`,
      },
    }
  })
})

const isFree = computed(() => collage.arrangement.direction === 'free')
const canMoveHandles = computed(() => editor.mode === 'frames' && !isFree.value)
const canMovePolaroids = computed(() => editor.mode === 'frames' && isFree.value)

/** A tap selects a Polaroid, also an empty one, unless a waiting photo needs a place. */
const sortsPolaroids = computed(() => canMovePolaroids.value && editor.selectedWaiting === null)

function labelOfPlace(slot: number): string {
  if (collage.slots[slot]) return t('editor.photo', { number: slot + 1 })
  return sortsPolaroids.value ? t('editor.emptyPlace', { number: slot + 1 }) : t('editor.addPhoto')
}

const selectedPolaroid = computed(() => {
  const place = editor.selectedFrame === null ? undefined : collagePlaces(collage)[editor.selectedFrame]
  return canMovePolaroids.value && place ? { place, css: onCanvas(place) } : null
})

/** Text mode moves the texts, Stickers mode all others. */
const movesStickers = computed(() => editor.mode === 'stickers' || editor.mode === 'text')
/** In every mode, unless the next tap has to choose a photo. */
const canTapStickers = computed(() => editor.selectedWaiting === null && !editor.swapping)

function labelOf({ picture }: Sticker): string {
  if (picture.kind === 'text') return picture.text
  return picture.kind === 'own' ? t('editor.ownSticker') : t(`stickers.${picture.name}`)
}

const stickers = computed(() => {
  const all = stickerPlaces(collage)
  return collage.stickers.map((sticker, index) => {
    const place = all[index]!
    return { id: sticker.id, label: labelOf(sticker), place, style: { ...onCanvas(place), zIndex: 100 + index } }
  })
})
const selectedSticker = computed(() => {
  const found = stickers.value.find(({ id }) => movesStickers.value && id === editor.selectedSticker)
  return found ? { place: found.place, css: found.style } : null
})

const buttons = computed(() =>
  editor.mode === 'text'
    ? [
        { button: 'copy' as const, label: t('editor.copyText') },
        { button: 'delete' as const, label: t('editor.deleteText') },
        { button: 'edit' as const, label: t('editor.editText') },
      ]
    : [
        { button: 'copy' as const, label: t('editor.copySticker') },
        { button: 'delete' as const, label: t('editor.deleteSticker') },
      ],
)

function press(button: 'delete' | 'edit' | 'copy') {
  if (button === 'delete') editor.removeSelectedSticker()
  else if (button === 'copy') editor.copySelectedSticker()
  else editor.startWriting(editor.selectedSticker)
}

const frame = useTemplateRef('frame')
/** The space of the collage can change, for example when the strip for waiting photos appears. */
const unit = ref(1)
const sizes = new ResizeObserver(() => (unit.value = unitsPerPixel(frame.value?.getBoundingClientRect(), collage.shape)))
onMounted(() => frame.value && sizes.observe(frame.value))
onUnmounted(() => sizes.disconnect())
const area = { frame: () => frame.value?.getBoundingClientRect(), collage: () => collage }

const photoGestures = useFingers<number>({
  ...area,
  enabled: () => editor.mode === 'pictures',
  pick(finger, _, current) {
    if (current !== null) return current
    const slot = slotAt(collage, finger)
    return slot !== null && collage.slots[slot] ? slot : null
  },
  begin: editor.select,
  move: editor.gesture,
})
const polaroidGestures = useFingers<number>({
  ...area,
  enabled: () => canMovePolaroids.value,
  // Two fingers move the selected Polaroid, wherever they are. That helps with small ones.
  pick: (finger, count, current) => (count > 1 ? editor.selectedFrame : null) ?? current ?? slotAt(collage, finger),
  begin: editor.beginPolaroid,
  move: editor.movePolaroid,
})
const stickerGestures = useFingers<string>({
  ...area,
  enabled: () => movesStickers.value,
  pick: (finger, count, current) =>
    (count > 1 ? editor.selectedSticker : null) ??
    current ??
    stickerAt(
      collage,
      finger,
      22 * unitsPerPixel(area.frame(), collage.shape),
      editor.mode === 'text' ? 'text' : 'sticker',
    ),
  begin: editor.beginSticker,
  move: editor.moveSticker,
})
const frameDrag = useFrameDrag({ ...area, enabled: () => canMoveHandles.value })

const gestures = computed(() => {
  const frames = isFree.value ? polaroidGestures : frameDrag
  const all = { pictures: photoGestures, frames, stickers: stickerGestures, text: stickerGestures }
  const { clickCapture, ...on } = all[editor.mode]
  return { clickCapture, on }
})

/** A cut-out dragged from the Photos app. Outside the collage, it lands on the nearest edge. */
function drop({ dataTransfer, clientX, clientY }: DragEvent) {
  const file = dataTransfer?.files[0]
  if (!file) return
  const { width, height } = canvasSize(collage.shape)
  const { x, y } = toCanvas(area.frame(), collage.shape, { x: clientX, y: clientY })
  const within = (share: number) => Math.min(Math.max(share, 0), 1)
  editor.addOwnSticker(file, { x: within(x / width), y: within(y / height) })
}

const input = useTemplateRef('input')
let slotToFill = 0

function tap(slot: number) {
  if (editor.tapSlot(slot)) return
  slotToFill = slot
  input.value?.open()
}
</script>

<style scoped>
.stage {
  flex: 1;
  min-height: 0;
  padding: 12px;
  background: var(--grey-2);
  /* Polaroids and stickers may reach over the edge, but not over the buttons around the collage. */
  overflow: clip;
  isolation: isolate;
  /* Gestures move the photos, never the page. */
  touch-action: none;
}

.measure {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.selected {
  border: 4px solid var(--ink);
  /* Keeps the black line visible on a dark photo */
  box-shadow: inset 0 0 0 1px var(--on-ink);
}

.selection {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}

/* The button cuts off the outer half of both lines. So 4 px are black and 1 px is white. */
.selection path {
  fill: none;
  stroke: var(--on-ink);
  stroke-width: 10px;
  vector-effect: non-scaling-stroke;
}

.selection path + path {
  stroke: var(--ink);
  stroke-width: 8px;
}

.space {
  height: 100%;
}

.slot {
  position: absolute;
}

/* The smallest stickers are smaller than a finger. */
.sticker::after {
  content: '';
  position: absolute;
  top: 50%;
  left: 50%;
  width: max(100%, 44px);
  height: max(100%, 44px);
  transform: translate(-50%, -50%);
}

.photo {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
}

.loading {
  background: var(--grey-4);
  animation: pulse 1.2s ease-in-out infinite alternate;
}

@keyframes pulse {
  from {
    opacity: 0;
  }
}
</style>
