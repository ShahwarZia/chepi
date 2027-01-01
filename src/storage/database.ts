import { type DBSchema, type IDBPDatabase, openDB } from 'idb'
import { type Collage, completeCollage, type OldCollage, pictureIds, withoutCopies } from '../model/collage'
import { type ImportedSticker, latestImported, latestUsed, type RecentSticker } from '../model/stickers'
import type { OpenedPhoto } from '../photos/openPhoto'

export type StoredCollage = { id: string; changedAt: number; collage: Collage }
export type PictureSize = 'full' | 'screen' | 'small'

interface ChepiDatabase extends DBSchema {
  collages: { key: string; value: Omit<StoredCollage, 'collage'> & { collage: OldCollage } }
  /** The copies of the photos and cut-outs. They are large, so they are stored only once. */
  pictures: { key: [photoId: string, size: PictureSize]; value: ArrayBuffer }
  /** The imported cut-outs of the whole app. Their pictures are in `pictures`. */
  imported: { key: string; value: ImportedSticker }
  /** The last used stickers of the whole app. Pictures of own ones are in `pictures`. */
  recent: { key: string; value: RecentSticker }
}

/** What a change of a collage adds to the lists of the whole app. */
export type NewInLists = { imported: ImportedSticker[]; recent: RecentSticker[] }

// The real app and the preview share one storage area. The base path keeps them apart.
const NAME = `chepi:${import.meta.env.BASE_URL}`

let connection: Promise<IDBPDatabase<ChepiDatabase>> | null = null

function database(): Promise<IDBPDatabase<ChepiDatabase>> {
  const forget = () => {
    connection = null
  }
  // iOS sometimes ends the connection of an app in the background. The next use opens a new one.
  connection ??= openDB<ChepiDatabase>(NAME, 4, {
    async upgrade(db, oldVersion, _, transaction) {
      if (oldVersion < 1) {
        db.createObjectStore('collages', { keyPath: 'id' })
        db.createObjectStore('pictures')
      }
      if (oldVersion < 2) {
        const imported = db.createObjectStore('imported', { keyPath: 'id' })
        // Cut-outs from before this list existed are only known by the collages that use them.
        for (const { changedAt, collage } of await transaction.objectStore('collages').getAll()) {
          for (const { picture } of collage.stickers ?? []) {
            if (picture.kind !== 'own') continue
            const { id, width, height } = picture
            void imported.put({ id, width, height, importedAt: changedAt })
          }
        }
      }
      if (oldVersion < 3) db.createObjectStore('recent', { keyPath: 'key' })
      if (oldVersion < 4) {
        // One after another, because they can be large.
        let cursor = await transaction.objectStore('collages').openCursor()
        while (cursor) {
          void cursor.update({ ...cursor.value, collage: withoutCopies(cursor.value.collage) })
          cursor = await cursor.continue()
        }
      }
    },
    terminated: forget,
  }).catch((error: unknown) => {
    forget()
    throw error
  })
  return connection
}

/** Stores a collage together with its new photos and cut-outs: either everything is saved or nothing. */
export async function saveCollage(
  stored: StoredCollage,
  newPhotos: OpenedPhoto[],
  { imported, recent }: NewInLists = { imported: [], recent: [] },
): Promise<void> {
  const transaction = (await database()).transaction(['collages', 'pictures', 'imported', 'recent'], 'readwrite')
  const pictures = transaction.objectStore('pictures')
  const requests = [
    ...newPhotos.flatMap(({ id, full, screen, small }) => [
      pictures.put(full, [id, 'full']),
      pictures.put(screen, [id, 'screen']),
      pictures.put(small, [id, 'small']),
    ]),
    ...imported.map((sticker) => transaction.objectStore('imported').put(sticker)),
    ...recent.map((sticker) => transaction.objectStore('recent').put(sticker)),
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

export async function loadImported(): Promise<ImportedSticker[]> {
  return latestImported(await (await database()).getAll('imported'))
}

export async function loadRecent(): Promise<RecentSticker[]> {
  return latestUsed(await (await database()).getAll('recent'))
}

export async function loadPicture(photoId: string, size: PictureSize): Promise<ArrayBuffer | undefined> {
  return (await database()).get('pictures', [photoId, size])
}

export async function deleteCollage(id: string): Promise<void> {
  await (await database()).delete('collages', id)
}

/**
 * Takes a sticker out of Custom. Its picture stays until `deleteUnusedPictures`, because Recent or a collage
 * may still use it. Older stickers that had no more room go too, otherwise one of them would come back.
 */
export async function removeImported(id: string): Promise<void> {
  const transaction = (await database()).transaction('imported', 'readwrite')
  const all = await transaction.store.getAll()
  const kept = latestImported(all).filter((sticker) => sticker.id !== id)
  const gone = all.filter((sticker) => !kept.includes(sticker))
  await Promise.all([...gone.map((sticker) => transaction.store.delete(sticker.id)), transaction.done])
}

/** The same for Recent. */
export async function removeRecent(key: string): Promise<void> {
  const transaction = (await database()).transaction('recent', 'readwrite')
  const all = await transaction.store.getAll()
  const kept = latestUsed(all).filter((sticker) => sticker.key !== key)
  const gone = all.filter((sticker) => !kept.includes(sticker))
  await Promise.all([...gone.map((sticker) => transaction.store.delete(sticker.key)), transaction.done])
}

/**
 * Shortens the lists of stickers, and deletes all pictures that neither these lists nor a collage use.
 * Only call this while no collage is open: undo could still bring back a photo that the saved collage no
 * longer contains.
 */
export async function deleteUnusedPictures(): Promise<void> {
  const transaction = (await database()).transaction(['collages', 'pictures', 'imported', 'recent'], 'readwrite')
  const collages = await transaction.objectStore('collages').getAll()
  const imported = transaction.objectStore('imported')
  const recent = transaction.objectStore('recent')
  const keptImported = new Set(latestImported(await imported.getAll()).map(({ id }) => id))
  const keptRecent = latestUsed(await recent.getAll())
  const recentKeys = new Set(keptRecent.map(({ key }) => key))
  const recentIds = keptRecent.flatMap(({ picture }) => (picture.kind === 'own' ? [picture.id] : []))
  const oldImported = (await imported.getAllKeys()).filter((id) => !keptImported.has(id))
  const oldRecent = (await recent.getAllKeys()).filter((key) => !recentKeys.has(key))
  const used = new Set([...keptImported, ...recentIds, ...collages.flatMap(({ collage }) => pictureIds(collage))])
  const pictures = transaction.objectStore('pictures')
  const unused = (await pictures.getAllKeys()).filter(([photoId]) => !used.has(photoId))
  await Promise.all([
    ...oldImported.map((id) => imported.delete(id)),
    ...oldRecent.map((key) => recent.delete(key)),
    ...unused.map((key) => pictures.delete(key)),
    transaction.done,
  ])
}

export function isStorageFull(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'QuotaExceededError'
}
