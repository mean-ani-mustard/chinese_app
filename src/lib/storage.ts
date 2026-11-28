// A tiny key-value store on top of IndexedDB, the browser's built-in database. Unlike localStorage
// (about 5 MB, strings only) it holds hundreds of megabytes and stores objects directly.
const DATABASE = 'dushu'
const STORE = 'state'

let database: Promise<IDBDatabase> | null = null

function openDatabase(): Promise<IDBDatabase> {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return database
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = action(db.transaction(STORE, mode).objectStore(STORE))
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export const readValue = <T>(key: string) => run<T | undefined>('readonly', (store) => store.get(key))

export const writeValue = (key: string, value: unknown) => run('readwrite', (store) => store.put(value, key))

// Version 1 of the app kept its data in localStorage; read it once so nothing is lost.
export function readLegacyValue<T>(key: string): T | undefined {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? undefined : (JSON.parse(raw) as T)
  } catch {
    return undefined
  }
}
