import type { Stroke } from './ink'

const SLOT = 'afu_draw_gallery_v1'
// 只保存最近一桌已揭晓的笔迹，图像和玩家姓名均不入库。按单键存储容量留有余量。
const LIMIT = 380_000
interface Sketch { turn: number; strokes: Stroke[] }
export function galleryStore(key: string) {
  let rows: Sketch[] = []
  try {
    const raw = localStorage.getItem(SLOT)
    if (raw && raw.length <= LIMIT) {
      const old = JSON.parse(raw)
      if (old.key === key && old.expires > Date.now() && Array.isArray(old.rows)) rows = old.rows
      else localStorage.removeItem(SLOT)
    }
  } catch { /* 不影响本局作画 */ }
  return {
    entries: () => rows,
    keep(turn: number, strokes: Stroke[]) {
      if (!strokes.length) return true
      const next = [...rows.filter(r => r.turn !== turn), { turn, strokes }].slice(-32)
      try {
        let raw = ''
        while (next.length) {
          raw = JSON.stringify({ key, expires: Date.now() + 86_400_000, rows: next })
          if (raw.length <= LIMIT) break
          next.shift()
        }
        if (!next.length) return false
        const complete = next.length > rows.length || rows.some(r => r.turn === turn) && next.length === rows.length
        localStorage.setItem(SLOT, raw)
        rows = JSON.parse(raw).rows
        return complete && localStorage.getItem(SLOT) === raw
      } catch { return false }
    },
    clear() {
      rows = []
      try {
        const old = JSON.parse(localStorage.getItem(SLOT) ?? 'null')
        if (old?.key === key) localStorage.removeItem(SLOT)
      } catch { /* 存储不可用 */ }
    },
  }
}
