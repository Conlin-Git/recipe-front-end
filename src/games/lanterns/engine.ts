import { pick, shuffle } from '../core/rng'
import { range, start, next, round, move, team, type Move, type Round } from '../shared/round'

export const signs = ['月', '梅', '鱼']
export interface State extends Round {
  hands: number[][]
  notes: number[][]
  oil: number
  errors: number
  lit: number
  wish: number
  count: number[]
  twin?: boolean
  bonus?: number
}
export const messages = (s: State, p: number) =>
  s.hands.flatMap((row, i) =>
    i === p || !s.oil ? [] : row.flatMap((x, j) => (x >= 0 && s.notes[i]![j] === -1 ? [i * 3 + j] : [])),
  )
const vacant = (s: State, p: number) => range(3).filter((x) => !s.notes[p]!.includes(x))
/** 这盏灯还可能是哪几种：标过就是那一种，没标过的排除自己其他灯上的 */
const candidates = (s: State, p: number, i: number) => (s.notes[p]![i]! >= 0 ? [s.notes[p]![i]!] : vacant(s, p))
// 同一架的三种组合，以未选的灯位编码。
export function twins(s: State, p: number) {
  if (!s.twin || s.oil < 3) return []
  const available = messages(s, p)
  return s.hands.flatMap((_, i) => range(3).flatMap(skip =>
    range(3).every(j => j === skip || available.includes(3 * i + j)) ? [move('twin', 3 * i + skip)] : []))
}
function moves(s: State, p: number): Move[] {
  const help = messages(s, p).map((k) => move('note', k))
  return help.concat(twins(s, p), s.hands[p]!.flatMap((x, j) => x === -2 ? [] : range(3).flatMap(v => {
    const lights = [move('light', j * 3 + v)]
    if (s.bonus && s.notes[p]![j] === -1 && v === s.wish) lights.push(move('bonus', j * 3 + v))
    return lights
  })))
}
const game = round<State>({
  setup(n, rng, o) {
    const hands = range(n).map(() => shuffle(rng, range(3)))
    return {
      ...start(n, '每人各有月、梅、鱼三盏灯。注记传给同伴。'),
      hands,
      notes: hands.map(() => [-1, -1, -1]),
      oil: n + 1,
      errors: 0,
      lit: 0,
      wish: 0,
      count: [0, 0, 0],
      ...(o.extVersion === 1 && o.xTwinNote === true ? { twin: true } : {}),
      ...(o.extVersion === 1 && (o.xWishBonus === 1 || o.xWishBonus === 2) ? { bonus: o.xWishBonus } : {}),
    }
  },
  view(s, p) {
    return { ...s, hands: s.hands.map((row, i) => row.map((x) => (x === -2 || (p !== null && p !== i) ? x : -1))) }
  },
  moves,
  apply(s, p, a) {
    const i = Math.floor(a.at / 3),
      j = a.at % 3
    if (a.type === 'twin') {
      s.oil -= 3
      for (const k of range(3)) if (j !== k) s.notes[i]![k] = s.hands[i]![k]!
      s.news = '并蒂灯 · 为 ' + (i + 1) + ' 号标记两盏，花了三滴油'
    } else if (a.type === 'note') {
      s.oil--
      s.notes[i]![j] = s.hands[i]![j]!
      s.news = '为 ' + (i + 1) + ' 号的第 ' + (j + 1) + ' 盏点上「' + signs[s.notes[i]![j]!] + '」'
    } else {
      const x = s.hands[p]![i]!
      s.hands[p]![i] = -2
      s.notes[p]![i] = x
      if (j === x) {
        s.lit++
        s.count[x]!++
        const bonus = a.type === 'bonus' && x === s.wish ? s.bonus! : 0
        if (!bonus) s.oil++
        s.scores = s.scores.map((v) => v + (s.wish === x ? 3 : 1) + bonus)
        s.news = bonus ? '心愿加彩，额外 +' + bonus + ' 分，不回油' : '放飞' + signs[x] + '灯，回收一滴灯油' + (x === s.wish ? '，还点亮了心愿' : '')
        if (s.wish === x) s.wish = (x + 1) % 3
      } else {
        s.errors++
        s.news = '这盏是' + signs[x] + '灯，风吹灭了它'
      }
    }
    if (s.errors >= 2) return team(s, false, '两盏灯熄灭，明晚再来吧')
    if (s.lit + s.errors === s.hands.length * 3) return team(s, true, '灯会圆满，大家点亮了 ' + s.lit + ' 盏灯')
    do {
      next(s)
    } while (s.hands[s.turn]!.every((x) => x === -2))
  },
  rate(s, p, a) {
    const i = Math.floor(a.at / 3),
      j = a.at % 3
    if (a.type === 'twin') return s.oil > 3 && vacant(s, i).length === 3 ? 10 : 1
    if (a.type === 'note') {
      const need = vacant(s, i).length
      return need <= 1 ? -1 : 5 + need + (i === (p + 1) % s.hands.length ? 1 : 0)
    }
    const opts = candidates(s, p, i)
    if (a.type === 'bonus') return opts.length === 1 && opts[0] === j && s.oil > 1 ? 15 : -8
    return !opts.includes(j) ? -8 : opts.length === 1 ? (j === s.wish ? 13 : 7) : 1
  },
})

export const engine: typeof game = {
  ...game,
  // 轻松档是全队的队友，可以猜错，不能把已经标明的灯送去别的楼
  ai(s, seat, difficulty, rng) {
    if (difficulty !== 'easy') return game.ai(s, seat, difficulty, rng)
    const list = moves(s, seat)
    const sane = list.filter((a) => a.type === 'note' || a.type === 'twin' || candidates(s, seat, Math.floor(a.at / 3)).includes(a.at % 3))
    return pick(rng, sane.length ? sane : list)
  },
}
