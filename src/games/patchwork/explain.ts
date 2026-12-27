import type { Explained, HintTarget, Summary } from '../core/registry'
import type { Seat } from '../core/types'
import { orient, sizeOf } from '../shared/polyomino'
import { HOLE_COST, INCOME_AT, PATCHES, SQUARE_BONUS } from './data'
import { FABRICS } from './fabrics'
import { advanceBy, cellsOf, emptyOf, incomeOf, reduce, seam, turnOf, type PwAction, type PwState } from './rules'

/** 走完这一步会顺带发生什么：过收入点、拿皮补丁、凑成 7×7、接着走。界面预告和解说共用 */
export function outcome(s: PwState, seat: Seat, action: PwAction): string[] {
  const { state, events } = reduce(s, seat, action)
  const income = events.reduce((n, e) => n + (e.type === 'income' ? e.amount : 0), 0)
  const rebate = s.rebate && action.type === 'buy' ? seam(s, seat, { ...action, id: s.ring[action.pick]! }) : null
  return [
    rebate ? `贴${rebate.count}块返${rebate.refund}枚` : '',
    income ? `过收入点领 ${income} 枚` : '',
    events.some((e) => e.type === 'square') ? `填满 7×7，加 ${SQUARE_BONUS} 分` : '',
    events.some((e) => e.type === 'leather' && !e.wasted) ? '拿到皮补丁' : '',
    state.holding === null && turnOf(state) === seat ? '之后还能接着走' : '',
  ].filter(Boolean)
}
/** 被子上的一块区域，按 QuiltBoard 的画布（四周各留 7，内部 180）换算成比例 */
function area(row: number, col: number, h: number, w: number): HintTarget {
  const unit = 20 / 194, edge = 7 / 194
  return { in: '.pw .mine-quilt', x: edge + col * unit, y: edge + row * unit, w: w * unit, h: h * unit }
}
const spot = (row: number, col: number) => `第 ${row + 1} 行第 ${col + 1} 列`

export function explain(s: PwState, seat: Seat, a: PwAction): Explained {
  const me = s.players[seat]!
  if (a.type === 'leather') return { text: `把皮补丁缝在${spot(a.row, a.col)}`, why: ['补上一个空格，少扣 2 分', ...outcome(s, seat, a)].join('；'), targets: [area(a.row, a.col, 1, 1)] }
  if (a.type === 'advance') {
    const steps = advanceBy(s, seat)
    return { text: `前进 ${steps} 格，得 ${steps} 枚纽扣`, why: [steps > 3 ? '落后得多，一次能拿不少纽扣' : '眼前的布不划算，先攒纽扣', ...outcome(s, seat, a)].join('；'), targets: ['.pw .advance'] }
  }
  const id = s.ring[a.pick]!, { price, time, income, cells } = PATCHES[id]!, { h, w } = sizeOf(orient(cellsOf(id), a))
  const left = INCOME_AT.filter((at) => at > me.at).length
  const turned = [a.flipped ? '翻面' : '', a.turn ? `${a.flipped ? '再' : ''}转 ${a.turn * 90}°` : ''].filter(Boolean).join('')
  const why = [income ? `还有 ${left} 次收入，这块一共能领回 ${left * income} 枚` : `盖住 ${cells.length} 格，少扣 ${cells.length * HOLE_COST} 分`, ...outcome(s, seat, a)].join('；')
  return {
    text: `买「${FABRICS[id]!.name}」（${a.quick ? '赶工 ' : ''}${price + (a.quick ? 2 : 0)} 枚、走 ${time - (a.quick ? 1 : 0)} 格），${turned ? `${turned}后` : ''}左上角对齐${spot(a.row, a.col)}`, why,
    targets: [`.pw .shop [data-offer="${id}"]`, area(a.row, a.col, h, w)],
  }
}
export function summarize(s: PwState): Summary {
  const empty = s.players.map(emptyOf)
  return { breakdown: [
    { label: '剩余纽扣', values: s.players.map((p) => p.buttons) },
    { label: '空格扣分', values: empty.map((n) => (n ? -n * HOLE_COST : 0)) },
    { label: '7×7 奖励', values: s.players.map((_, i) => (s.square === i ? SQUARE_BONUS : 0)) },
    { label: '剩下的空格', values: empty, plain: true },
    { label: '布上的纽扣收入', values: s.players.map(incomeOf), plain: true },
  ] }
}
