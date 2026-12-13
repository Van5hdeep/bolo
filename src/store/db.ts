/**
 * A very small IndexedDB layer: one database, a few object stores keyed by `id`.
 * The app keeps everything in memory and writes through to IndexedDB, so screens stay
 * synchronous and saving never blocks the page. Where IndexedDB is missing (tests, very old
 * browsers) it keeps data in memory only.
 */

export const DB_NAME = 'bolo'
const DB_VERSION = 1
export const STORES = ['visits', 'sos'] as const
export type StoreName = (typeof STORES)[number]

let dbPromise: Promise<IDBDatabase | null> | null = null

function open(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null)
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s, { keyPath: 'id' })
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
      req.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
  return dbPromise
}

export async function getAll<T>(store: StoreName): Promise<T[]> {
  const db = await open()
  if (!db) return []
  return new Promise((resolve) => {
    const req = db.transaction(store, 'readonly').objectStore(store).getAll()
    req.onsuccess = () => resolve(req.result as T[])
    req.onerror = () => resolve([])
  })
}

/** Write records; resolves false if the device refused (full, private mode). */
export async function putAll(store: StoreName, records: { id: string }[]): Promise<boolean> {
  const db = await open()
  if (!db || records.length === 0) return db !== null
  return new Promise((resolve) => {
    const tx = db.transaction(store, 'readwrite')
    for (const r of records) tx.objectStore(store).put(r)
    tx.oncomplete = () => resolve(true)
    tx.onerror = () => resolve(false)
    tx.onabort = () => resolve(false)
  })
}

export async function removeAll(store: StoreName, ids: string[]): Promise<void> {
  const db = await open()
  if (!db || ids.length === 0) return
  await new Promise<void>((resolve) => {
    const tx = db.transaction(store, 'readwrite')
    for (const id of ids) tx.objectStore(store).delete(id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => resolve()
  })
}

/** Ask the browser not to clear our data when the phone is low on space. */
export async function askPersistence(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false
    return (await navigator.storage.persisted()) || (await navigator.storage.persist())
  } catch {
    return false
  }
}
