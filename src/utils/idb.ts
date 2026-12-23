/** 极简 IndexedDB 键值存储：卡带与即时存档只留在用户自己的浏览器里。 */
const NAME = 'afu'
const STORES = ['roms', 'states'] as const
export type StoreName = (typeof STORES)[number]

let opening: Promise<IDBDatabase> | null = null
function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1)
    request.onupgradeneeded = () => { for (const s of STORES) if (!request.result.objectStoreNames.contains(s)) request.result.createObjectStore(s) }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => { opening = null; reject(request.error ?? new Error('无法打开本地存储')) }
  })
  return opening
}
async function run<T>(store: StoreName, mode: IDBTransactionMode, action: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const request = action(db.transaction(store, mode).objectStore(store))
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('本地存储读写失败'))
  })
}
export const idbGet = <T>(store: StoreName, key: string) => run(store, 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>)
export const idbSet = (store: StoreName, key: string, value: unknown) => run(store, 'readwrite', (s) => s.put(value, key))
export const idbDelete = (store: StoreName, key: string) => run(store, 'readwrite', (s) => s.delete(key))
export const idbKeys = (store: StoreName) => run(store, 'readonly', (s) => s.getAllKeys()) as Promise<string[]>
