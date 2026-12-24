/** 存在这台设备上的小东西：隐私模式、空间满了、存的内容坏了都安静退回默认值，不影响使用。 */
export function readBox<T>(key: string, parse: (saved: unknown) => T): T {
  let saved: unknown = null
  try { saved = JSON.parse(localStorage.getItem(key) ?? 'null') } catch { /* 坏了就当没有 */ }
  return parse(saved)
}
export function writeBox(key: string, value: unknown): boolean {
  try { localStorage.setItem(key, JSON.stringify(value)); return true } catch { return false }
}
export const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
export const within = (v: unknown, low: number, high: number, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : fallback)
