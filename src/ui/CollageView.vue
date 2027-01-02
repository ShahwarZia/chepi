<template>
  <div class="view" :style="{ '--ratio': size.width / size.height }">
    <svg :viewBox="`0 0 ${size.width} ${size.height}`" aria-hidden="true">
      <rect :width="size.width" :height="size.height" :fill="hasBackground ? 'none' : collage.style.color" />
      <g v-for="{ slot, rect, place, viewBox, photo } in polaroids" :key="slot" :transform="turned(place)">
        <PolaroidPaper :frame="place.frame" />
        <svg v-if="photo && url(photo.id)" v-bind="rect" :viewBox preserveAspectRatio="none">
          <image :href="url(photo.id)" :width="photo.width" :height="photo.height" preserveAspectRatio="none" />
        </svg>
        <rect v-else v-bind="rect" class="empty" />
      </g>
      <template v-for="{ slot: index, rect, radius, photo, viewBox } in tiles" :key="index">
        <clipPath v-if="radius > 0" :id="`${id}-${index}`">
          <rect v-bind="rect" :rx="radius" />
        </clipPath>
        <g v-if="photo && url(photo.id)" :clip-path="radius > 0 ? `url(#${id}-${index})` : undefined">
          <svg v-bind="rect" :viewBox preserveAspectRatio="none">
            <image :href="url(photo.id)" :width="photo.width" :height="photo.height" preserveAspectRatio="none" />
          </svg>
        </g>
        <rect v-else v-bind="rect" :rx="radius" class="empty" />
      </template>
      <template v-for="{ slot, rect, photo, viewBox, path } in outlined" :key="slot">
        <template v-if="photo && url(photo.id)">
          <clipPath :id="`${id}-${slot}`">
            <path :d="path" clip-rule="evenodd" />
          </clipPath>
          <g :clip-path="`url(#${id}-${slot})`">
            <svg v-bind="rect" :viewBox preserveAspectRatio="none">
              <image :href="url(photo.id)" :width="photo.width" :height="photo.height" preserveAspectRatio="none" />
            </svg>
          </g>
        </template>
        <path v-else :d="path" fill-rule="evenodd" class="empty" />
      </template>
      <template v-for="{ id: stickerId, href, text, place } in stickers" :key="stickerId">
        <TextView v-if="text" class="text" :content="text" :frame="place.frame" :transform="turned(place)" />
        <image v-else v-bind="place.frame" :href :transform="turned(place)" preserveAspectRatio="none" />
      </template>
    </svg>
    <CollageBackground
      v-if="hasBackground"
      class="background"
      :area
      :color="collage.style.color"
      :paths="paths"
      :photo="collage.style.photo ? url(collage.style.photo.id) : undefined"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { canvasSize, type Rect } from '../model/canvas'
import { backgroundPaths } from '../model/borderShapes'
import { type Collage, collagePlaces, cornerRadius, drawOrder, isGrid, stickerPlaces } from '../model/collage'
import { pathOf } from '../model/outline'
import { patternArea } from '../model/patterns'
import { visibleRect } from '../model/placement'
import { centerOf, type Place } from '../model/polaroids'
import { stickerUrl } from '../stickers/library'
import TextView from '../text/TextView.vue'
import CollageBackground from './CollageBackground.vue'
import PolaroidPaper from './PolaroidPaper.vue'

const { collage, url } = defineProps<{
  collage: Collage
  /** The address of a photo, or nothing while it is not loaded yet. */
  url: (photoId: string) => string | undefined
}>()

const id = useId()
const size = computed(() => canvasSize(collage.shape))
// Each part on its own: only if one of these changes, the pattern is made again, and not for every move of a finger.
const shape = computed(() => collage.shape)
const style = computed(() => collage.style)
const isFree = computed(() => collage.arrangement.direction === 'free')
// Hearts and stars follow the lines of a grid, but nothing follows the other layouts.
const grid = computed(() => (isGrid(collage.arrangement) ? collage.arrangement : null))
const area = computed(() => patternArea(shape.value))
const paths = computed(() => backgroundPaths(grid.value, style.value, area.value))
const hasBackground = computed(() => collage.style.pattern !== null || collage.style.photo !== null)

/**
 * Photos without space between them often meet inside one pixel of the screen. The background would
 * shine through there as a thin line. So each photo reaches a little under the next one.
 */
function overlap(rect: Rect): Rect {
  const { width, height } = size.value
  const { gap, edge } = collage.style
  if (gap > 0 || !grid.value) return rect
  const shortSide = Math.min(width, height)
  const extra = shortSide * 0.004
  const isLast = (end: number, side: number) => end > side - edge * shortSide - 1
  return {
    ...rect,
    width: rect.width + (isLast(rect.x + rect.width, width) ? 0 : extra),
    height: rect.height + (isLast(rect.y + rect.height, height) ? 0 : extra),
  }
}

const slots = computed(() => {
  const places = collagePlaces(collage)
  return drawOrder(collage).map((slot) => {
    const place = places[slot]!
    const rect = place.photo
    const photo = collage.slots[slot] ?? null
    const radius = cornerRadius(collage, rect)
    if (!photo) return { slot, place, rect, radius, photo: null, viewBox: '' }
    const visible = visibleRect(photo, rect)
    const viewBox = [
      visible.x * photo.width,
      visible.y * photo.height,
      visible.width * photo.width,
      visible.height * photo.height,
    ].join(' ')
    return { slot, place, rect: overlap(rect), radius, photo, viewBox }
  })
})
const polaroids = computed(() => (isFree.value ? slots.value : []))
const tiles = computed(() => (grid.value ? slots.value : []))
const outlined = computed(() =>
  slots.value.flatMap((slot) => (slot.place.outline ? [{ ...slot, path: pathOf(slot.place.outline) }] : [])),
)

const stickers = computed(() => {
  const places = stickerPlaces(collage)
  return collage.stickers.map(({ id, picture }, index) => ({
    id,
    place: places[index]!,
    text: picture.kind === 'text' ? picture : null,
    href: picture.kind === 'own' ? url(picture.id) : picture.kind === 'library' ? stickerUrl(picture.name) : undefined,
  }))
})

function turned({ frame, angle }: Place): string {
  const { x, y } = centerOf(frame)
  return `rotate(${angle} ${x} ${y})`
}
</script>

<style scoped>
.view {
  position: relative;
  aspect-ratio: var(--ratio);
  isolation: isolate;
}

/* Outside the flow: Safari would otherwise use the 300 px that every SVG without a size has. */
.view > svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

/* A layer of its own. A pattern has thousands of shapes, which must not be drawn again for every move. */
.background {
  z-index: -1;
  will-change: transform;
}

.empty {
  fill: var(--empty, var(--grey-3));
}
</style>
