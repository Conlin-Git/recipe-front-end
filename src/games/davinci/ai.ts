/**
 * 三档 AI，只看自己座位的脱敏局面。
 * 轻松：随便挑一块随便猜。普通：精确算概率，猜把握最大的，过半才继续。
 * 大师：另外参考别人猜错的记录，并比较「把新牌藏好」和「猜错亮出」之后自己会不会更容易被猜中，再决定要不要继续；抽哪种颜色、百搭放哪、亮哪一块也按同一标准选。
 */
import { pick, shuffle } from '../core/rng'
import type { Difficulty, Seat } from '../core/types'
import { exposed, infer, type Slot } from './infer'
import { relayColor, arrange, blockedAt, COLORS, gapsFor, JOKER, type Color, type DavinciAction, type DavinciState, type Tile } from './rules'

type Rng = () => number
/** 猜过某个数字的人，自己还拿着同一块牌的可能性打这个折：大多数人不会拿自己有的牌去猜，但可能是骗人 */
const TRUST = 0.15
/**
 * 继续猜的门槛 = 基准 + 猜错亮牌多带来的暴露 × WEIGHT + 对手猜得不准的程度 × CALM。
 * 对手老是猜错，自己的暗牌就安全，不必冒险；对手猜得准，藏着也守不住，不如多猜几块。数值由几万局自对弈调出。
 */
const BASE = 0.45, WEIGHT = 1.5, CALM = 2, PAR = 0.4
/** 没抽到牌的回合，猜错要亮自己原有的暗牌，得过半才值得 */
const BARE = 0.5

/** 某一家牌列换成 row 之后的局面，刚抽的牌算已经放好 */
const withRow = (s: DavinciState, seat: Seat, row: Tile[]): DavinciState => ({ ...s, drawn: null, rows: s.rows.map((r, i) => (i === seat ? row : r)) })
const inserted = (row: Tile[], tile: Tile, at: number) => [...row.slice(0, at), tile, ...row.slice(at)]
/** 只凭公开信息，自己的牌列里最容易被猜中的那块有多大把握 */
const danger = (s: DavinciState, seat: Seat, row: Tile[]) => Math.max(0, ...exposed(withRow(s, seat, row), seat).map((slot) => Math.max(...slot.p)))
/** 从几种摆法里挑暴露最少的；差不多时随机，免得百搭总放在同一处 */
const hide = <T>(options: T[], after: (option: T) => Tile[], s: DavinciState, seat: Seat, rng: Rng): T =>
  options.map((option) => ({ option, cost: danger(s, seat, after(option)) + rng() * 0.06 })).reduce((a, b) => (b.cost < a.cost ? b : a)).option

/** 把握最大的一猜，并列时随机 */
export function likeliest(slots: Slot[], rng?: Rng) {
  const list = (rng ? shuffle(rng, slots) : slots).map((slot) => { const p = Math.max(...slot.p); return { slot, n: slot.p.indexOf(p), p } })
  return list.reduce((a, b) => (b.p > a.p + 1e-9 ? b : a))
}
/** 大师的推理，提示一步的理由也用它 */
export const master = (s: DavinciState, seat: Seat) => infer(s, seat, { trust: TRUST })
function threshold(s: DavinciState, seat: Seat): number {
  if (!s.drawn) return BARE
  const row = s.rows[seat]!, gap = gapsFor(row, s.drawn)[0]!
  const others = s.log.filter((g) => g.seat !== seat), rate = (others.filter((g) => g.ok).length + 4 * PAR) / (others.length + 4)
  return BASE + CALM * (PAR - rate) + WEIGHT * (danger(s, seat, inserted(row, { ...s.drawn, up: true }, gap)) - danger(s, seat, inserted(row, { ...s.drawn, up: false }, gap)))
}

/** count 块百搭放进 size 个位置的所有放法 */
function layouts(size: number, count: number): number[][] {
  if (!count) return [[]]
  return Array.from({ length: size }, (_, at) => at).flatMap((at) => layouts(size, count - 1).filter((rest) => !rest.includes(at)).map((rest) => [at, ...rest]))
}
/** 试想抽到这种颜色的每一种可能并藏进牌列，取平均暴露最少的颜色 */
function bestColor(s: DavinciState, seat: Seat, colors: Color[], rng: Rng): Color {
  const row = s.rows[seat]!, known = s.rows.flatMap((r, i) => r.filter((t) => t.up || i === seat))
  const cost = (c: Color) => {
    const open = Array.from({ length: s.options.joker ? 13 : 12 }, (_, n) => n).filter((n) => !known.some((t) => t.c === c && t.n === n))
    const each = open.map((n) => { const tile: Tile = { k: s.dealt, c, n, up: false }; return danger(s, seat, inserted(row, tile, gapsFor(row, tile)[0]!)) })
    return each.reduce((a, b) => a + b, 0) / Math.max(1, each.length)
  }
  return colors.map((c) => ({ c, cost: cost(c) + rng() * 0.02 })).reduce((a, b) => (b.cost < a.cost ? b : a)).c
}

export function think(s: DavinciState, seat: Seat, difficulty: Difficulty, rng: Rng): DavinciAction {
  const row = s.rows[seat]!, hard = difficulty === 'hard'
  switch (s.phase) {
    case 'ready': {
      const options = layouts(row.length, row.filter((t) => t.n === JOKER).length)
      return { type: 'ready', at: hard ? hide(options, (at) => arrange(row, at), s, seat, rng) : pick(rng, options) }
    }
    case 'draw': {
      const colors = COLORS.filter((c) => s.left[c])
      return { type: 'draw', c: hard && colors.length > 1 ? bestColor(s, seat, colors, rng) : pick(rng, colors) }
    }
    case 'place': {
      const gaps = gapsFor(row, s.drawn!)
      return { type: 'place', at: hard ? hide(gaps, (at) => inserted(row, s.drawn!, at), s, seat, rng) : pick(rng, gaps) }
    }
    case 'reveal': {
      if (s.drawn && s.drawn.n !== JOKER && rng() < 0.4) return { type:'showDrawn' }
      const mine = row.flatMap((t, at) => (t.up ? [] : [at]))
      return { type: 'reveal', at: hard ? hide(mine, (at) => row.map((t, i) => (i === at ? { ...t, up: true } : t)), s, seat, rng) : pick(rng, mine) }
    }
    default: return guess(s, seat, difficulty, rng)
  }
}

function guess(s: DavinciState, seat: Seat, difficulty: Difficulty, rng: Rng): DavinciAction {
  const color = relayColor(s)
  const allowed = (t: Tile) => !t.up && (color === null || t.c === color)
  if (color !== null && !s.rows.some((row,i) => i !== seat && row.some(allowed))) return { type:'stop' }
  if (difficulty === 'easy') {
    if (s.streak && rng() < 0.7) return { type: 'stop' }
    const { to, at } = pick(rng, s.rows.flatMap((row, to) => (to === seat ? [] : row.flatMap((t, at) => (!allowed(t) ? [] : [{ to, at }])))))
    // 只排除一眼就知道不对的数字
    const open = blockedAt(s, seat, to, at).flatMap((reason, n) => (reason ? [] : [n]))
    return { type: 'guess', to, at, n: open.length ? pick(rng, open) : 0 }
  }
  const { slot, n, p } = likeliest((difficulty === 'hard' ? master(s, seat) : infer(s, seat)).filter(x => allowed(s.rows[x.seat]![x.at]!)), rng)
  if (s.streak && p < (difficulty === 'hard' ? threshold(s, seat) : 0.5)) return { type: 'stop' }
  return { type: 'guess', to: slot.seat, at: slot.at, n }
}
