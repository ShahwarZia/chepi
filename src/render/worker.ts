import type { Collage } from '../model/collage'
import { loadPicture } from '../storage/database'
import { renderCollage } from './renderCollage'

export type RenderTask = {
  collage: Collage
  /** Pictures that are not stored yet. The worker loads all others itself. */
  unsaved: Map<string, ArrayBuffer>
  /** The stickers from the library, by the id of the sticker */
  stickers: Map<string, ImageBitmap>
}
/** Null if the picture could not be made. */
export type RenderAnswer = Blob | null

// The type check uses the browser library, in which `self` is a window.
const worker = self as unknown as {
  onmessage: ((event: MessageEvent<RenderTask>) => void) | null
  postMessage(message: RenderAnswer): void
}

worker.onmessage = async ({ data: { collage, unsaved, stickers } }) => {
  const picture = await renderCollage(collage, {
    load: async (id) => unsaved.get(id) ?? loadPicture(id, 'full'),
    librarySticker: async ({ id }) => {
      const bitmap = stickers.get(id)
      if (!bitmap) throw new Error('A sticker is missing')
      return bitmap
    },
  }).catch(() => null)
  worker.postMessage(picture)
}
