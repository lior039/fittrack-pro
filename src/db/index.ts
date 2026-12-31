import { normalizeSettings } from './defaults'
import type { AppSettings, StoreName } from './types'

export const DB_NAME = 'fittrack-pro'
/**
 * v2 adds workout sessions, routines, recipes, measurements, recovery, planner and photos.
 * v3 adds Fight Academy history and state. Both upgrades only add stores.
 */
export const DB_VERSION = 3

interface StoreDefinition {
  name: StoreName
  keyPath: string
  indexes?: { name: string; keyPath: string }[]
}

/**
 * Every store is created up front and never removed. Upgrades only add stores
 * and indexes, so existing user data is preserved.
 */
export const STORE_DEFINITIONS: StoreDefinition[] = [
  { name: 'settings', keyPath: 'id' },
  { name: 'workouts', keyPath: 'id', indexes: [{ name: 'date', keyPath: 'date' }] },
  {
    name: 'exercises',
    keyPath: 'id',
    indexes: [
      { name: 'name', keyPath: 'name' },
      { name: 'muscle', keyPath: 'primaryMuscle' },
    ],
  },
  { name: 'boxingSessions', keyPath: 'id', indexes: [{ name: 'date', keyPath: 'date' }] },
  {
    name: 'foods',
    keyPath: 'id',
    indexes: [
      { name: 'name', keyPath: 'name' },
      { name: 'barcode', keyPath: 'barcode' },
    ],
  },
  { name: 'meals', keyPath: 'id' },
  { name: 'diary', keyPath: 'id', indexes: [{ name: 'date', keyPath: 'date' }] },
  { name: 'weights', keyPath: 'id', indexes: [{ name: 'date', keyPath: 'date' }] },
  { name: 'steps', keyPath: 'id', indexes: [{ name: 'date', keyPath: 'date' }] },
  { name: 'activity', keyPath: 'id', indexes: [{ name: 'date', keyPath: 'date' }] },
  { name: 'active', keyPath: 'id' },
  { name: 'routines', keyPath: 'id' },
  { name: 'recipes', keyPath: 'id' },
  { name: 'measurements', keyPath: 'id', indexes: [{ name: 'date', keyPath: 'date' }] },
  { name: 'recovery', keyPath: 'id', indexes: [{ name: 'date', keyPath: 'date' }] },
  { name: 'planner', keyPath: 'id', indexes: [{ name: 'date', keyPath: 'date' }] },
  { name: 'photos', keyPath: 'id', indexes: [{ name: 'date', keyPath: 'date' }] },
  { name: 'fightSessions', keyPath: 'id', indexes: [{ name: 'date', keyPath: 'date' }] },
  { name: 'fightState', keyPath: 'id' },
]

let cache: { name: string; promise: Promise<IDBDatabase> } | null = null

export function openDb(name = DB_NAME): Promise<IDBDatabase> {
  if (cache && cache.name === name) return cache.promise

  const promise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser'))
      return
    }

    const request = indexedDB.open(name, DB_VERSION)

    request.onupgradeneeded = () => {
      const db = request.result
      const transaction = request.transaction

      for (const store of STORE_DEFINITIONS) {
        const objectStore = db.objectStoreNames.contains(store.name)
          ? transaction?.objectStore(store.name)
          : db.createObjectStore(store.name, { keyPath: store.keyPath })
        if (!objectStore) continue

        for (const index of store.indexes ?? []) {
          if (!objectStore.indexNames.contains(index.name)) {
            objectStore.createIndex(index.name, index.keyPath)
          }
        }
      }
    }

    request.onsuccess = () => {
      const db = request.result
      // Another tab is upgrading: close so it is not blocked; the next call reopens.
      db.onversionchange = () => {
        db.close()
        if (cache?.promise === promise) cache = null
      }
      resolve(db)
    }
    request.onerror = () => reject(request.error ?? new Error('Failed to open database'))
    // An older tab still holds the database. The request stays pending and succeeds
    // once that tab closes its connection, so this is not an error.
    request.onblocked = () => console.warn('Database upgrade waiting for another tab to close')
  })

  cache = { name, promise }
  promise.catch(() => {
    if (cache?.promise === promise) cache = null
  })
  return promise
}

export async function closeDb(): Promise<void> {
  if (!cache) return
  const current = cache
  cache = null
  const db = await current.promise.catch(() => null)
  db?.close()
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
  })
}

function txDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed'))
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'))
  })
}

export async function readAll<T>(store: StoreName, dbName = DB_NAME): Promise<T[]> {
  const db = await openDb(dbName)
  const transaction = db.transaction(store, 'readonly')
  return requestResult(transaction.objectStore(store).getAll() as IDBRequest<T[]>)
}

export async function readByIndex<T>(
  store: StoreName,
  index: string,
  key: IDBValidKey,
  dbName = DB_NAME,
): Promise<T[]> {
  const db = await openDb(dbName)
  const transaction = db.transaction(store, 'readonly')
  return requestResult(transaction.objectStore(store).index(index).getAll(key) as IDBRequest<T[]>)
}

export async function readRecord<T>(
  store: StoreName,
  key: IDBValidKey,
  dbName = DB_NAME,
): Promise<T | undefined> {
  const db = await openDb(dbName)
  const transaction = db.transaction(store, 'readonly')
  return requestResult(transaction.objectStore(store).get(key) as IDBRequest<T | undefined>)
}

export async function countRecords(store: StoreName, dbName = DB_NAME): Promise<number> {
  const db = await openDb(dbName)
  const transaction = db.transaction(store, 'readonly')
  return requestResult(transaction.objectStore(store).count())
}

export async function putRecord<T>(store: StoreName, value: T, dbName = DB_NAME): Promise<void> {
  const db = await openDb(dbName)
  const transaction = db.transaction(store, 'readwrite')
  await requestResult(transaction.objectStore(store).put(value))
}

export async function putMany<T>(store: StoreName, values: T[], dbName = DB_NAME): Promise<void> {
  if (values.length === 0) return
  const db = await openDb(dbName)
  const transaction = db.transaction(store, 'readwrite')
  const objectStore = transaction.objectStore(store)
  await Promise.all(values.map((value) => requestResult(objectStore.put(value))))
}

export async function deleteRecord(
  store: StoreName,
  key: IDBValidKey,
  dbName = DB_NAME,
): Promise<void> {
  const db = await openDb(dbName)
  const transaction = db.transaction(store, 'readwrite')
  await requestResult(transaction.objectStore(store).delete(key))
}

export async function deleteMany(
  store: StoreName,
  keys: IDBValidKey[],
  dbName = DB_NAME,
): Promise<void> {
  if (keys.length === 0) return
  const db = await openDb(dbName)
  const transaction = db.transaction(store, 'readwrite')
  const objectStore = transaction.objectStore(store)
  await Promise.all(keys.map((key) => requestResult(objectStore.delete(key))))
}

export async function clearStore(store: StoreName, dbName = DB_NAME): Promise<void> {
  const db = await openDb(dbName)
  const transaction = db.transaction(store, 'readwrite')
  await requestResult(transaction.objectStore(store).clear())
}

/** Writes records to several stores in a single atomic transaction. */
export async function writeAtomic(
  writes: { store: StoreName; values: unknown[] }[],
  dbName = DB_NAME,
): Promise<void> {
  if (writes.length === 0) return
  const db = await openDb(dbName)
  const transaction = db.transaction(
    writes.map((write) => write.store),
    'readwrite',
  )
  for (const write of writes) {
    const objectStore = transaction.objectStore(write.store)
    for (const value of write.values) objectStore.put(value)
  }
  await txDone(transaction)
}

/** Clears and repopulates stores atomically. Used by backup restore only. */
export async function replaceAllAtomic(
  data: Partial<Record<StoreName, unknown[]>>,
  dbName = DB_NAME,
): Promise<void> {
  const stores = Object.keys(data) as StoreName[]
  if (stores.length === 0) return
  const db = await openDb(dbName)
  const transaction = db.transaction(stores, 'readwrite')
  for (const store of stores) {
    const objectStore = transaction.objectStore(store)
    objectStore.clear()
    for (const value of data[store] ?? []) objectStore.put(value)
  }
  await txDone(transaction)
}

export async function getSettings(dbName = DB_NAME): Promise<AppSettings> {
  const stored = await readRecord<AppSettings>('settings', 'app', dbName)
  if (stored) return normalizeSettings(stored)

  const created = normalizeSettings(undefined)
  await putRecord('settings', created, dbName)
  return created
}

export type SettingsPatch = Partial<
  Omit<AppSettings, 'id' | 'createdAt' | 'goals' | 'profile' | 'rest' | 'ai' | 'dashboard'>
> & {
  goals?: Partial<AppSettings['goals']>
  profile?: Partial<AppSettings['profile']>
  rest?: Partial<AppSettings['rest']>
  ai?: Partial<AppSettings['ai']>
  dashboard?: Partial<AppSettings['dashboard']>
}

export async function updateSettings(patch: SettingsPatch, dbName = DB_NAME): Promise<AppSettings> {
  const current = await getSettings(dbName)
  const next = normalizeSettings({
    ...current,
    ...patch,
    goals: { ...current.goals, ...(patch.goals ?? {}) },
    profile: { ...current.profile, ...(patch.profile ?? {}) },
    rest: { ...current.rest, ...(patch.rest ?? {}) },
    ai: { ...current.ai, ...(patch.ai ?? {}) },
    dashboard: { ...current.dashboard, ...(patch.dashboard ?? {}) },
    createdAt: current.createdAt,
    updatedAt: new Date().toISOString(),
  })
  await putRecord('settings', next, dbName)
  return next
}
