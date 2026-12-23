/** 牌的排布：按可用宽高挑一个最大的牌面尺寸，放不下就缩小，缩到下限还放不下就让容器滚动。只算坐标，不碰 DOM。 */
export interface Box { x: number; y: number; w: number; h: number }
export interface Spot { x: number; y: number }

/** 牌面高宽比与底部露出的厚度 */
export const RATIO = 1.3
export const LIP = 4
export const tall = (w: number) => Math.round(w * RATIO)

const PAD = 5, INNER = 2
/** 「新的一组」空位的宽度，按几张牌算 */
const SLOT = 2.6

/** gap：同一行里两组的间隔；row：两行的间隔，要留得下红边组的原因标签 */
export interface TableSize { max: number; min: number; gap: number; row: number }
export interface TableLayout { w: number; frames: Box[]; tiles: Map<number, Spot & { set: number; at: number }>; slot: Box | null; height: number }
export function layTable(sets: readonly (readonly number[])[], width: number, height: number, size: TableSize, withSlot: boolean): TableLayout {
  for (let w = size.max; ; w--) {
    const plan = flow(sets, width, w, size, withSlot)
    if (plan.height <= height || w <= size.min) return plan
  }
}
function flow(sets: readonly (readonly number[])[], width: number, w: number, { gap, row }: TableSize, withSlot: boolean): TableLayout {
  const h = tall(w) + LIP, per = Math.max(1, Math.floor((width - PAD * 2 + INNER) / (w + INNER)))
  const frames: Box[] = [], tiles: TableLayout['tiles'] = new Map()
  let x = 0, y = 0, line = 0
  const put = (bw: number, bh: number): Box => {
    if (x > 0 && x + bw > width) { x = 0; y += line + row; line = 0 }
    const box = { x, y, w: bw, h: bh }
    x += bw + gap
    line = Math.max(line, bh)
    return box
  }
  sets.forEach((set, i) => {
    // 特别长的顺子在窄屏上自己折成两行
    const cols = Math.min(per, set.length), rows = Math.ceil(set.length / per)
    const box = put(cols * (w + INNER) - INNER + PAD * 2, rows * (h + INNER) - INNER + PAD * 2)
    frames.push(box)
    set.forEach((t, at) => tiles.set(t, { x: box.x + PAD + (at % per) * (w + INNER), y: box.y + PAD + Math.floor(at / per) * (h + INNER), set: i, at }))
  })
  const slot = withSlot ? put(Math.min(width, Math.round(w * SLOT) + PAD * 2), h + PAD * 2) : null
  return { w, frames, tiles, slot, height: y + line }
}
/** 落点在这一组的第几张前面 */
export function indexInSet(box: Box, count: number, w: number, x: number, y: number): number {
  const per = Math.max(1, Math.round((box.w - PAD * 2 + INNER) / (w + INNER))), row = Math.max(0, Math.floor((y - box.y - PAD) / (tall(w) + LIP + INNER)))
  return Math.min(count, row * per + Math.max(0, Math.min(per, Math.round((x - box.x - PAD) / (w + INNER)))))
}

export interface RackLayout { w: number; per: number; spots: Spot[]; height: number; left: number }
const GAP = 4
/** 行数越少越好，每行张数尽量一样多；牌面小于 min 就多排一行，高度不够再继续缩到 min */
export function layRack(count: number, width: number, height: number, size: { max: number; min: number }): RackLayout {
  const n = Math.max(1, count), widest = (per: number) => Math.min(size.max, Math.floor((width + GAP) / per - GAP))
  for (let rows = 1; ; rows++) {
    const per = Math.ceil(n / rows)
    if (widest(per) < size.min && per > 1) continue
    // 这么多行摆得下时，在高度允许的范围里取最大的牌面
    const room = Math.floor(((height + GAP) / rows - GAP - LIP) / RATIO), w = Math.max(size.min, Math.min(widest(per), room)), step = tall(w) + LIP + GAP
    const left = Math.max(0, Math.floor((width - per * (w + GAP) + GAP) / 2))
    return { w, per, left, height: rows * step - GAP, spots: Array.from({ length: count }, (_, i) => ({ x: left + (i % per) * (w + GAP), y: Math.floor(i / per) * step })) }
  }
}
export function indexInRack(plan: RackLayout, count: number, x: number, y: number): number {
  const row = Math.max(0, Math.floor(y / (tall(plan.w) + LIP + GAP))), col = Math.max(0, Math.min(plan.per - 1, Math.floor((x - plan.left) / (plan.w + GAP))))
  return Math.min(count, row * plan.per + col)
}
