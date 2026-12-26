export type Rect = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>
type Size = Pick<DOMRect, 'width' | 'height'>
// 两端共用相同的避让区。只取实际出牌和副露，不把整张空毡面排除在外。
export const tableKeep = '[data-table-keep], .round-actions, .river, .banner, .replay, .reopen, .mj .middle, .mj .sets, .guandan .trail, .guandan .passed, .ddz .zone > *'
const space = 7
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** 先贴近说话的座位，再试避让区的四边。用屏幕坐标，麻将桌单独旋转后也成立。 */
export function tableBubbleBox(area: Rect, size: Size, seat: Rect | undefined, keep: Rect[]): Rect | null {
  const { width, height } = size
  const left = area.left + space, right = area.right - width - space
  const top = area.top + space, bottom = area.bottom - height - space
  if (right < left || bottom < top) return null
  const x = clamp(((seat ?? area).left + (seat ?? area).right - width) / 2, left, right)
  const y = clamp(!seat ? top : seat.bottom + space + height <= area.bottom ? seat.bottom + space : seat.top - space - height, top, bottom)
  const xs = [x, left, right], ys = [y, top, bottom]
  for (const r of keep) {
    xs.push(r.left - width - space, r.right + space)
    ys.push(r.top - height - space, r.bottom + space)
  }
  let best: Rect | null = null, distance = Infinity
  for (const l of xs) for (const t of ys) {
    if (l < left || l > right || t < top || t > bottom) continue
    const d = (l - x) ** 2 + (t - y) ** 2
    if (d >= distance) continue
    if (keep.some(r => l < r.right + space && l + width > r.left - space && t < r.bottom + space && t + height > r.top - space)) continue
    best = { left: l, top: t, right: l + width, bottom: t + height }
    if (!d) return best
    distance = d
  }
  return best
}
