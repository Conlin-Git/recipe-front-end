import { rollDie } from '../core/rng'
import { round, range, move, start, finish, next, type Round } from '../shared/round'
export const cols = range(11).map((i) => i + 2)
export const top = (i: number) => 13 - 2 * Math.abs(i - 7)
export interface State extends Round {
  soloCamp?: boolean
  rerolls?: number[]
  saved: number[][]
  owners: number[]
  progress: number[]
  dice: number[]
}
export const used = (s: State) => cols.filter((i) => s.progress[i])
export const height = (s: State, i: number) => s.saved[s.turn]![i]! + s.progress[i]!
export function campHeight(s: State, i: number) {
  const extra = s.soloCamp && used(s).length === 1 && s.progress[i]! >= 2 ? 1 : 0
  return Math.min(top(i), height(s, i) + extra)
}
// 两种顺序都试。只剩一个空位且两组都能开新道时，玩家可以二选一。
export function routes(s: State) {
  const d = s.dice,
    result: number[][] = []
  if (!d.length) return result
  for (const k of [1, 2, 3]) {
    const a = d[0]! + d[k]!,
      b = d.reduce((t, x) => t + x) - a
    for (const pair of [
      [a, b],
      [b, a],
    ]) {
      const selected: number[] = [],
        open = new Set(used(s))
      for (const i of pair) {
        if (s.owners[i] !== -1 || height(s, i) + selected.filter((j) => i === j).length >= top(i)) continue
        if (!open.has(i) && open.size >= 3) continue
        open.add(i)
        selected.push(i)
      }
      selected.sort((a, b) => a - b)
      if (selected.length && !result.some((r) => r.join() === selected.join())) result.push(selected)
    }
  }
  return result
}
function pass(s: State) {
  s.progress.fill(0)
  s.dice = []
  next(s)
}
export const engine = round<State>({
  setup(n, rng, opts) {
    let candidates = range(n),
      high = 0
    do {
      const rolls = candidates.map(() => rollDie(rng) + rollDie(rng))
      high = Math.max(...rolls)
      candidates = candidates.filter((_, i) => rolls[i] === high)
    } while (candidates.length > 1)
    const turn = candidates[0]!
    return {
      ...start(n, turn + 1 + ' 号掷出 ' + high + ' 点先行'),
      turn,
      ...(opts?.extVersion === 1 && opts.xRidgeCamp === true ? { soloCamp: true } : {}),
      ...(opts?.extVersion === 1 && (opts.xRerollRoute === 1 || opts.xRerollRoute === 2) ? { rerolls: range(n).fill(opts.xRerollRoute) } : {}),
      saved: range(n).map(() => range(13).fill(0)),
      owners: range(13).fill(-1),
      progress: range(13).fill(0),
      dice: [],
    }
  },
  moves(s) {
    if (s.dice.length) {
      const moves = routes(s).map((_, i) => move('climb', i))
      if (moves.length && s.rerolls?.[s.turn]) moves.push(move('reroll'))
      return moves
    }
    return used(s).length ? [move('roll'), move('camp')] : [move('roll')]
  },
  apply(s, p, a, rng) {
    if (a.type === 'roll' || a.type === 'reroll') {
      if (a.type === 'reroll') s.rerolls![p]!--
      s.dice = range(4).map(() => rollDie(rng))
      s.news = s.dice.join(' · ')
      if (!routes(s).length) {
        s.news += ' 无路可走，本回合白子撤回'
        pass(s)
      }
    } else if (a.type === 'climb') {
      const r = routes(s)[a.at]!
      for (const i of r) s.progress[i]!++
      s.dice = []
      s.news = r.join('、') + ' 号道前进 · 停手才能锁定'
    } else {
      const won: number[] = []
      for (const i of used(s)) {
        s.saved[p]![i] = campHeight(s, i)
        if (s.saved[p]![i] === top(i)) {
          s.owners[i] = p
          won.push(i)
          for (const [j, row] of s.saved.entries()) if (j !== p) row[i] = 0
          s.scores[p]!++
        }
      }
      s.news = p + 1 + ' 号' + (won.length ? '锁定 ' + won.join('、') + ' 号道' : '扎营')
      if (s.scores[p]! >= 3) {
        s.progress.fill(0)
        finish(s, p + 1 + ' 号率先登顶三条跑道', [p])
      } else pass(s)
    }
  },
  rate(s, p, a, d) {
    if (a.type === 'climb')
      return routes(s)[a.at]!.reduce(
        (v, i) => v + 10 / top(i) + height(s, i) * 0.15 + (height(s, i) + 1 === top(i) ? 6 : 0),
        0,
      )
    if (a.type === 'reroll') return routes(s).every(r => r.length === 1) && used(s).length < 3 ? 3 : 0
    if (a.type === 'roll') return d === 'hard' ? 6 : 4
    return used(s).reduce((v, i) => v + s.progress[i]! + (campHeight(s, i) - height(s, i)) + (campHeight(s, i) >= top(i) ? 10 : 0), 0) + Number(s.scores[p] === 2)
  },
})
