/** 拆过的邀请函：同一个房间只拆一次，再点链接直接到加入界面。 */
const KEY = 'fz_letters', MAX = 40

function read(): string[] {
  try { const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(list) ? list.filter((c) => typeof c === 'string') : [] } catch { return [] }
}
export const letterOpened = (code: string) => read().includes(code)
export function rememberLetter(code: string) {
  try { localStorage.setItem(KEY, JSON.stringify([code, ...read().filter((c) => c !== code)].slice(0, MAX))) } catch { /* 不可写时下次再拆一遍 */ }
}
