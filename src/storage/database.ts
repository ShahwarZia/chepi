import { type DBSchema, type IDBPDatabase, openDB } from 'idb'
import { type Collage, completeCollage, type OldCollage, pictureIds, withoutCopies } from '../model/collage'
import { type History, idsWithSteps } from '../model/history'
import { type ImportedSticker, latestImported, latestUsed, type RecentSticker } from '../model/stickers'
import type { OpenedPhoto } from '../photos/openPhoto'

export type StoredCollage = { id: string; changedAt: number; collage: Collage }
/** The undo and redo steps of a collage. The present state is the collage itself. */
type StoredSteps = { id: string; past: readonly OldCollage[]; future: readonly OldCollage[] }
export type PictureSize = 'full' | 'screen' | 'small'

interface ChepiDatabase extends DBSchema {
  collages: { key: string; value: Omit<StoredCollage, 'collage'> & { collage: OldCollage } }
  /** Apart from the collages, because the start screen does not need them. */
  steps: { key: string; value: StoredSteps }
  /** The copies of the photos and cut-outs. They are large, so they are stored only once. */
  pictures: { key: [photoId: string, size: PictureSize]; value: ArrayBuffer }
  /** The imported cut-outs of the whole app. Their pictures are in `pictures`. */
  imported: { key: string; value: ImportedSticker }
  /** The last used stickers of the whole app. Pictures of own ones are in `pictures`. */
  recent: { key: string; value: RecentSticker }
}

/** What a change of a collage adds to the lists of the whole app. */
export type NewInLists = { imported: ImportedSticker[]; recent: RecentSticker[] }

type SaveOptions = {
  /** Its present state is the collage. Without it, the steps on the phone stay as they are. */
  history?: History<Collage>
  photos?: OpenedPhoto[]
  lists?: NewInLists
  /** Pictures that are needed, although nothing on the phone uses them. */
  keep?: string[]
  /** True if a later change is already being saved. */
  isOutdated?: () => boolean
}

// The real app and the preview share one storage area. The base path keeps them apart.
const NAME = `chepi:${import.meta.env.BASE_URL}`
const ALL = ['collages', 'steps', 'pictures', 'imported', 'recent'] as const

let connection: Promise<IDBPDatabase<ChepiDatabase>> | null = null

function database(): Promise<IDBPDatabase<ChepiDatabase>> {
  const forget = () => {
    connection = null
  }
  // iOS sometimes ends the connection of an app in the background. The next use opens a new one.
  connection ??= openDB<ChepiDatabase>(NAME, 5, {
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
      if (oldVersion < 5) db.createObjectStore('steps', { keyPath: 'id' })
    },
    terminated: forget,
  }).catch((error: unknown) => {
    forget()
    throw error
  })
  return connection
}

/** Saves a collage. If the phone is full, the undo steps of the other collages make room for it. */
export async function saveCollage(stored: StoredCollage, options: SaveOptions = {}): Promise<void> {
  const { keep = [], isOutdated = () => false } = options
  try {
    await store(stored, options)
  } catch (error) {
    if (!isStorageFull(error) || isOutdated()) throw error
    await cleanUp(keep, new Set([stored.id]))
    // Otherwise this older state would replace the later one.
    if (isOutdated()) throw error
    await store(stored, options)
  }
}

/** Stores a collage with its steps, new photos and cut-outs: either everything is saved or nothing. */
async function store(
  stored: StoredCollage,
  { history, photos: newPhotos = [], lists: { imported, recent } = { imported: [], recent: [] } }: SaveOptions,
): Promise<void> {
  const transaction = (await database()).transaction(ALL, 'readwrite')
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
    ...(history
      ? [transaction.objectStore('steps').put({ id: stored.id, past: history.past, future: history.future })]
      : []),
  ]
  // Without this, the browser first reports every request back to the app. If the app is closed in
  // that moment, the change would be lost.
  transaction.commit()
  await Promise.all([...requests, transaction.done])
}

/** The steps of a collage, or null if there are none or if they cannot be read. */
function readSteps(steps: StoredSteps | undefined, present: Collage): History<Collage> | null {
  if (!steps) return null
  const read = (states: readonly OldCollage[]) =>
    states.map((state) => {
      pictureIds(state)
      return completeCollage(state)
    })
  try {
    return { past: read(steps.past), present, future: read(steps.future) }
  } catch {
    return null
  }
}

/** Reads the collage again, so that it always fits its steps. Null if it is no longer there. */
export async function loadWithSteps(id: string): Promise<{ stored: StoredCollage; history: History<Collage> | null } | null> {
  const transaction = (await database()).transaction(['collages', 'steps'])
  const [found, steps] = await Promise.all([
    transaction.objectStore('collages').get(id),
    transaction.objectStore('steps').get(id).catch(() => undefined),
  ])
  if (!found) return null
  const collage = completeCollage(found.collage)
  return { stored: { ...found, collage }, history: readSteps(steps, collage) }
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
  const transaction = (await database()).transaction(['collages', 'steps'], 'readwrite')
  await Promise.all([
    transaction.objectStore('collages').delete(id),
    transaction.objectStore('steps').delete(id),
    transaction.done,
  ])
}

/**
 * Takes a sticker out of Custom. Its picture stays until `cleanUp`, because Recent or a collage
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

/** The pictures of all steps, or null if the steps cannot be read. */
function picturesOfSteps({ past, future }: StoredSteps): string[] | null {
  try {
    return [...past, ...future].flatMap(pictureIds)
  } catch {
    return null
  }
}

/**
 * Deletes what nothing needs any more: steps of collages that do not keep them, stickers that have no more
 * room in their list, and all pictures that are then unused. `keep` lists pictures that stay in any case.
 * `withSteps` are the only collages that keep their steps. Without it, these are the ones changed last.
 */
export async function cleanUp(keep: string[] = [], withSteps?: Set<string>): Promise<void> {
  const transaction = (await database()).transaction(ALL, 'readwrite')
  const collages = await transaction.objectStore('collages').getAll()
  const imported = transaction.objectStore('imported')
  const recent = transaction.objectStore('recent')
  const keptImported = new Set(latestImported(await imported.getAll()).map(({ id }) => id))
  const keptRecent = latestUsed(await recent.getAll())
  const recentKeys = new Set(keptRecent.map(({ key }) => key))
  const recentIds = keptRecent.flatMap(({ picture }) => (picture.kind === 'own' ? [picture.id] : []))
  const oldImported = (await imported.getAllKeys()).filter((id) => !keptImported.has(id))
  const oldRecent = (await recent.getAllKeys()).filter((key) => !recentKeys.has(key))
  const steps = transaction.objectStore('steps')
  const allowed = withSteps ?? idsWithSteps(collages)
  const oldSteps: string[] = []
  const used = new Set([...keep, ...keptImported, ...recentIds, ...collages.flatMap(({ collage }) => pictureIds(collage))])
  for (const stored of await steps.getAll()) {
    const inSteps = allowed.has(stored.id) ? picturesOfSteps(stored) : null
    if (inSteps) for (const id of inSteps) used.add(id)
    else oldSteps.push(stored.id)
  }
  const pictures = transaction.objectStore('pictures')
  const unused = (await pictures.getAllKeys()).filter(([photoId]) => !used.has(photoId))
  await Promise.all([
    ...oldSteps.map((id) => steps.delete(id)),
    ...oldImported.map((id) => imported.delete(id)),
    ...oldRecent.map((key) => recent.delete(key)),
    ...unused.map((key) => pictures.delete(key)),
    transaction.done,
  ])
}

export function isStorageFull(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'QuotaExceededError'
}
