import { type Kind, makeCopies, NoTransparencyError, type PhotoCopies } from './copies'

export type WorkerTask = { file: Blob; kind: Kind }
/** Null if the worker cannot open the picture. The page may still be able to. */
export type WorkerAnswer = PhotoCopies | 'no transparency' | null

// The type check uses the browser library, in which `self` is a window.
const worker = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerTask>) => void) | null
  postMessage(message: WorkerAnswer, transfer: Transferable[]): void
}

worker.onmessage = async ({ data }) => {
  try {
    const bitmap = await createImageBitmap(data.file, { imageOrientation: 'from-image' })
    const copies = await makeCopies(bitmap, bitmap.width, bitmap.height, data.kind)
    worker.postMessage(copies, [copies.full, copies.screen, copies.small])
  } catch (error) {
    worker.postMessage(error instanceof NoTransparencyError ? 'no transparency' : null, [])
  }
}
