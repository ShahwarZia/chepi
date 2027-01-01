import type { Photo } from '../model/placement'
import { makeCopies, type PhotoCopies } from './copies'
import type { WorkerAnswer } from './worker'

export type OpenedPhoto = Photo & PhotoCopies

let worker: Worker | null = null

function openInWorker(file: Blob): Promise<WorkerAnswer> {
  worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  const current = worker
  return new Promise((resolve) => {
    current.onmessage = ({ data }: MessageEvent<WorkerAnswer>) => resolve(data)
    current.onerror = () => {
      current.terminate()
      worker = null
      resolve(null)
    }
    current.postMessage(file)
  })
}

/** An image element can open some formats that a worker cannot, for example HEIC in Safari. */
async function openOnPage(file: Blob): Promise<PhotoCopies> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return await makeCopies(image, image.naturalWidth, image.naturalHeight)
  } finally {
    URL.revokeObjectURL(url)
  }
}

let last: Promise<unknown> = Promise.resolve()

/**
 * Makes JPEG copies of a photo, turned the way the camera was held. The work happens in a worker,
 * so the app stays usable. Photos are opened one after another, because each needs much memory.
 */
export function openPhoto(file: Blob): Promise<OpenedPhoto> {
  const opened = last.then(async () => {
    const copies = (await openInWorker(file)) ?? (await openOnPage(file))
    return { id: crypto.randomUUID(), ...copies }
  })
  last = opened.catch(() => undefined)
  return opened
}
