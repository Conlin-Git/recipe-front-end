/** 哪些房间已经撕过票：记在本机，最近 20 个；存不了时只在这次打开期间有效。 */
const KEY = 'fz_torn', MAX = 20
const here = new Set<string>()
/** 第一次进这个房间返回 true，同时记下 */
export function firstVisit(code: string): boolean {
  let past: string[] = []
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); if (Array.isArray(v)) past = v.filter((c) => typeof c === 'string') } catch { /* 坏了就当没有 */ }
  if (here.has(code) || past.includes(code)) return false
  here.add(code)
  try { localStorage.setItem(KEY, JSON.stringify([code, ...past].slice(0, MAX))) } catch { /* 只影响刷新后会再演一次 */ }
  return true
}
