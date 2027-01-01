import type { Photo } from '../model/placement'
import { type Kind, makeCopies, NoTransparencyError, type PhotoCopies } from './copies'
import type { WorkerAnswer, WorkerTask } from './worker'

export type OpenedPhoto = Photo & PhotoCopies

let worker: Worker | null = null

function openInWorker(task: WorkerTask): Promise<WorkerAnswer> {
  worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  const current = worker
  return new Promise((resolve) => {
    current.onmessage = ({ data }: MessageEvent<WorkerAnswer>) => resolve(data)
    current.onerror = () => {
      current.terminate()
      worker = null
      resolve(null)
    }
    current.postMessage(task)
  })
}

/** An image element can open some formats that a worker cannot, for example HEIC in Safari. */
async function openOnPage({ file, kind }: WorkerTask): Promise<PhotoCopies> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return await makeCopies(image, image.naturalWidth, image.naturalHeight, kind)
  } finally {
    URL.revokeObjectURL(url)
  }
}

let last: Promise<unknown> = Promise.resolve()

/**
 * Makes copies of a photo or a cut-out, turned the way the camera was held. The work happens in a worker,
 * so the app stays usable. Photos are opened one after another, because each needs much memory.
 */
export function openPhoto(file: Blob, kind: Kind = 'photo'): Promise<OpenedPhoto> {
  const opened = last.then(async () => {
    const task = { file, kind }
    const copies = (await openInWorker(task)) ?? (await openOnPage(task))
    if (copies === 'no transparency') throw new NoTransparencyError()
    return { id: crypto.randomUUID(), ...copies }
  })
  last = opened.catch(() => undefined)
  return opened
}
