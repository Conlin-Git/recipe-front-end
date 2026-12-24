/** 桌子抽屉里的小收藏。八音盒纸带只存在这台设备上，最多留 20 条，新的在前；存不了时安静跳过。 */
export interface Tape {
  id: string
  /** 游戏编号，见 games/catalog.ts */
  game: string
  at: number
  /** 按座位排的名字 */
  names: string[]
  /** 每一步：座位、距开局的毫秒数、是不是关键一步 */
  notes: Array<[seat: number, ms: number, key: 0 | 1]>
}
const KEY = 'fz_tapes', MAX = 20

export function loadTapes(): Tape[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((t) => t && typeof t.id === 'string' && Array.isArray(t.notes) && Array.isArray(t.names)) : []
  } catch { return [] }
}
/** 同一局重复保存只留一条 */
export function saveTape(tape: Tape): boolean {
  try { localStorage.setItem(KEY, JSON.stringify([tape, ...loadTapes().filter((t) => t.id !== tape.id)].slice(0, MAX))); return true } catch { return false }
}
export function dropTape(id: string) {
  try { localStorage.setItem(KEY, JSON.stringify(loadTapes().filter((t) => t.id !== id))) } catch { /* 删不掉下次再试 */ }
}
