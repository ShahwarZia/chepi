import { type DBSchema, type IDBPDatabase, openDB } from 'idb'
import { type Collage, completeCollage, type OldCollage } from '../model/collage'
import type { OpenedPhoto } from '../photos/openPhoto'

export type StoredCollage = { id: string; changedAt: number; collage: Collage }
export type PictureSize = 'full' | 'screen' | 'small'

interface ChepiDatabase extends DBSchema {
  collages: { key: string; value: Omit<StoredCollage, 'collage'> & { collage: OldCollage } }
  /** The JPEG copies of the photos. They are large, so they are stored only once. */
  pictures: { key: [photoId: string, size: PictureSize]; value: ArrayBuffer }
}

// The real app and the preview share one storage area. The base path keeps them apart.
const NAME = `chepi:${import.meta.env.BASE_URL}`

let connection: Promise<IDBPDatabase<ChepiDatabase>> | null = null

function database(): Promise<IDBPDatabase<ChepiDatabase>> {
  const forget = () => {
    connection = null
  }
  // iOS sometimes ends the connection of an app in the background. The next use opens a new one.
  connection ??= openDB<ChepiDatabase>(NAME, 1, {
    upgrade(db) {
      db.createObjectStore('collages', { keyPath: 'id' })
      db.createObjectStore('pictures')
    },
    terminated: forget,
  }).catch((error: unknown) => {
    forget()
    throw error
  })
  return connection
}

/** Stores a collage together with its new photos: either everything is saved or nothing. */
export async function saveCollage(stored: StoredCollage, newPhotos: OpenedPhoto[]): Promise<void> {
  const transaction = (await database()).transaction(['collages', 'pictures'], 'readwrite')
  const pictures = transaction.objectStore('pictures')
  const requests = [
    ...newPhotos.flatMap(({ id, full, screen, small }) => [
      pictures.put(full, [id, 'full']),
      pictures.put(screen, [id, 'screen']),
      pictures.put(small, [id, 'small']),
    ]),
    transaction.objectStore('collages').put(stored),
  ]
  // Without this, the browser first reports every request back to the app. If the app is closed in
  // that moment, the change would be lost.
  transaction.commit()
  await Promise.all([...requests, transaction.done])
}

/** All collages, the latest first. */
export async function loadCollages(): Promise<StoredCollage[]> {
  const collages = await (await database()).getAll('collages')
  return collages
    .map((stored) => ({ ...stored, collage: completeCollage(stored.collage) }))
    .sort((a, b) => b.changedAt - a.changedAt)
}

export async function loadPicture(photoId: string, size: PictureSize): Promise<ArrayBuffer | undefined> {
  return (await database()).get('pictures', [photoId, size])
}

export async function deleteCollage(id: string): Promise<void> {
  await (await database()).delete('collages', id)
}

/**
 * Deletes photos that no collage uses. Only call this while no collage is open: undo could still
 * bring back a photo that the saved collage no longer contains.
 */
export async function deleteUnusedPictures(): Promise<void> {
  const transaction = (await database()).transaction(['collages', 'pictures'], 'readwrite')
  const collages = await transaction.objectStore('collages').getAll()
  const used = new Set(
    collages.flatMap(({ collage }) => [...collage.slots, ...collage.tray].map((photo) => photo?.id)),
  )
  const pictures = transaction.objectStore('pictures')
  const unused = (await pictures.getAllKeys()).filter(([photoId]) => !used.has(photoId))
  await Promise.all([...unused.map((key) => pictures.delete(key)), transaction.done])
}

export function isStorageFull(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'QuotaExceededError'
}
