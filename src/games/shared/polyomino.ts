/** 多格拼块：旋转、镜像、落点校验与连通区域。纯函数，引擎、AI 和界面共用。坐标一律是 [行, 列]。 */
export type Cell = readonly [row: number, col: number]
export type Shape = readonly Cell[]
export interface Pose { turn: number; flipped: boolean }
export interface Placement extends Pose { row: number; col: number; cells: Cell[] }

const order = (a: Cell, b: Cell) => a[0] - b[0] || a[1] - b[1]
/** 平移到左上角并排好序，形状相同则结果相同 */
export function normalize(shape: Shape): Cell[] {
  const top = Math.min(...shape.map((c) => c[0])), left = Math.min(...shape.map((c) => c[1]))
  return shape.map(([r, c]) => [r - top, c - left] as const).sort(order)
}
/**
 * 顺时针转 turn 个 90°，flipped 时先左右镜像。
 * 返回的格子与传入的一一对应、顺序不变（多米诺这类每格内容不同的拼块要靠它认出哪一格是哪一格），左上角对齐到 0。
 */
export function orient(shape: Shape, { turn, flipped }: Pose): Cell[] {
  let cells: Cell[] = shape.map(([r, c]) => (flipped ? [r, -c] : [r, c]))
  for (let i = 0; i < ((turn % 4) + 4) % 4; i++) cells = cells.map(([r, c]) => [c, -r])
  const top = Math.min(...cells.map((c) => c[0])), left = Math.min(...cells.map((c) => c[1]))
  return cells.map(([r, c]) => [r - top, c - left])
}
export const sizeOf = (shape: Shape) => ({ h: Math.max(...shape.map((c) => c[0])) + 1, w: Math.max(...shape.map((c) => c[1])) + 1 })
export const moveTo = (shape: Shape, row: number, col: number): Cell[] => shape.map(([r, c]) => [r + row, c + col])
/** 去掉看起来一样的朝向。ordered：两格内容不同（多米诺），转 180° 也算不同 */
export function poses(shape: Shape, { mirror = true, ordered = false } = {}): Array<Pose & { cells: Cell[] }> {
  const seen = new Set<string>(), out: Array<Pose & { cells: Cell[] }> = []
  for (const flipped of mirror ? [false, true] : [false]) for (let turn = 0; turn < 4; turn++) {
    const cells = orient(shape, { turn, flipped }), key = (ordered ? cells : [...cells].sort(order)).join('|')
    if (!seen.has(key)) { seen.add(key); out.push({ turn, flipped, cells }) }
  }
  return out
}
/** 每一格都在棋盘内且空着 */
export const fits = (free: (row: number, col: number) => boolean, h: number, w: number, cells: Shape) => cells.every(([r, c]) => Number.isInteger(r) && Number.isInteger(c) && r >= 0 && c >= 0 && r < h && c < w && free(r, c))
/** 所有合法放法。ok 是额外条件，例如必须挨着同类地形 */
export function placements(shape: Shape, h: number, w: number, free: (row: number, col: number) => boolean, { mirror = true, ordered = false, ok }: { mirror?: boolean; ordered?: boolean; ok?: (cells: Cell[]) => boolean } = {}): Placement[] {
  return poses(shape, { mirror, ordered }).flatMap(({ turn, flipped, cells }) => {
    const size = sizeOf(cells), out: Placement[] = []
    for (let row = 0; row + size.h <= h; row++) for (let col = 0; col + size.w <= w; col++) {
      const at = moveTo(cells, row, col)
      if (fits(free, h, w, at) && (!ok || ok(at))) out.push({ turn, flipped, row, col, cells: at })
    }
    return out
  })
}
export const neighbors = ([r, c]: Cell): Cell[] => [[r - 1, c], [r, c + 1], [r + 1, c], [r, c - 1]]
/** 按 kind 相同划分连通区域；kind 返回 null 的格子不参与。每个区域给出格子下标（行 × w + 列） */
export function regions<K>(h: number, w: number, kind: (row: number, col: number) => K | null): Array<{ kind: K; cells: number[] }> {
  const seen = new Set<number>(), out: Array<{ kind: K; cells: number[] }> = []
  for (let start = 0; start < h * w; start++) {
    const k = kind(Math.floor(start / w), start % w)
    if (k === null || seen.has(start)) continue
    const cells = [start]
    seen.add(start)
    for (const at of cells) for (const [r, c] of neighbors([Math.floor(at / w), at % w])) {
      const next = r * w + c
      if (r < 0 || c < 0 || r >= h || c >= w || seen.has(next) || kind(r, c) !== k) continue
      seen.add(next)
      cells.push(next)
    }
    out.push({ kind: k, cells })
  }
  return out
}
/** 有没有一块 n × n 的全满方块，有则给出左上角 */
export function fullSquare(filled: (row: number, col: number) => boolean, h: number, w: number, n: number): Cell | null {
  const run = Array<number>(w).fill(0)
  for (let r = 0; r < h; r++) {
    let previous = 0
    for (let c = 0; c < w; c++) {
      const above = run[c]!
      run[c] = filled(r, c) ? Math.min(above, c ? run[c - 1]! : 0, previous) + 1 : 0
      previous = above
      if (run[c]! >= n) return [r - n + 1, c - n + 1]
    }
  }
  return null
}
