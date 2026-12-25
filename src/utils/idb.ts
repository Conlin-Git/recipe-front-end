/** 极简 IndexedDB 键值存储：卡带与即时存档只留在用户自己的浏览器里。 */
const NAME = 'afu'
const STORES = ['roms', 'states'] as const
export type StoreName = (typeof STORES)[number]

let opening: Promise<IDBDatabase> | null = null
function open(): Promise<IDBDatabase> {
  if (opening) return opening
  const own: Promise<IDBDatabase> = new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1)
    request.onupgradeneeded = () => { for (const s of STORES) if (!request.result.objectStoreNames.contains(s)) request.result.createObjectStore(s) }
    request.onsuccess = () => {
      const db = request.result
      // 切到后台太久会被系统断开，别的标签页要升级也会让我们让开：旧连接不能再用，下次重新打开
      db.onclose = () => forget(own)
      db.onversionchange = () => { forget(own); db.close() }
      resolve(db)
    }
    request.onerror = () => { forget(own); reject(request.error ?? new Error('无法打开本地存储')) }
  })
  return (opening = own)
}
const forget = (own: Promise<IDBDatabase>) => { if (opening === own) opening = null }
/** 连接断了的几种报法。空间不够、内容存不了这些再试也没用 */
const cut = (error: unknown) => ['InvalidStateError', 'UnknownError', 'AbortError'].includes((error as DOMException | null)?.name ?? 'AbortError')

async function run<T>(store: StoreName, mode: IDBTransactionMode, action: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const used = open()
  try { return await once(await used, store, mode, action) } catch (error) {
    if (!cut(error)) throw error
    // 换条新连接再来一次。读、写、删都是整条覆盖，重做结果一样
    forget(used)
    return once(await open(), store, mode, action)
  }
}
const once = <T>(db: IDBDatabase, store: StoreName, mode: IDBTransactionMode, action: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  const deal = db.transaction(store, mode), request = action(deal.objectStore(store))
  // 写的要等整笔落定：空间不够时是先报成功、收尾那一刻才作废的
  if (mode === 'readonly') request.onsuccess = () => resolve(request.result)
  else deal.oncomplete = () => resolve(request.result)
  // 整笔作废时这里只说「被中止」，真正的原因在 onabort 里
  request.onerror = () => { if (request.error?.name !== 'AbortError') reject(request.error) }
  deal.onabort = () => reject(deal.error?.name === 'QuotaExceededError' ? new Error('这台设备的存储空间不够了，清出一些再试', { cause: deal.error }) : deal.error ?? new DOMException('本地存储读写失败', 'AbortError'))
})
export const idbGet = <T>(store: StoreName, key: string) => run(store, 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>)
export const idbSet = (store: StoreName, key: string, value: unknown) => run(store, 'readwrite', (s) => s.put(value, key))
export const idbDelete = (store: StoreName, key: string) => run(store, 'readwrite', (s) => s.delete(key))
export const idbKeys = (store: StoreName) => run(store, 'readonly', (s) => s.getAllKeys()) as Promise<string[]>
