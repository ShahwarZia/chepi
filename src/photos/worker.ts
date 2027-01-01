import { makeCopies, type PhotoCopies } from './copies'

export type WorkerAnswer = PhotoCopies | null

// The type check uses the browser library, in which `self` is a window.
const worker = self as unknown as {
  onmessage: ((event: MessageEvent<Blob>) => void) | null
  postMessage(message: WorkerAnswer, transfer: Transferable[]): void
}

worker.onmessage = async ({ data }) => {
  try {
    const bitmap = await createImageBitmap(data, { imageOrientation: 'from-image' })
    const copies = await makeCopies(bitmap, bitmap.width, bitmap.height)
    worker.postMessage(copies, [copies.full, copies.screen, copies.small])
  } catch {
    worker.postMessage(null, [])
  }
}
