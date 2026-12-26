import { shuffle } from '../core/rng'
import { range, start, next, round, move, team, type Round } from '../shared/round'

export interface State extends Round {
  code: number[]
  blocked: number[]
  clues: number[][]
  fixed: number[]
  clock: number
  lives: number
}
export const wire = (k: number) => 'ABCD'[Math.floor(k / 4)] + ' 排 ≠ ' + ((k % 4) + 1)
const allowed = (s: State, k: number) => s.fixed[k >> 2] === -1 && !s.fixed.includes(k % 4) && !s.blocked.includes(k)
// 按公开排除项和自己手里的线索，穷举至多 24 种接法。
export function solutions(s: State, p: number) {
  const possible: number[][] = []
  function visit(row: number[]) {
    const i = row.length
    if (i === 4) {
      possible.push(row)
      return
    }
    for (const x of range(4)) {
      const k = 4 * i + x
      if (row.includes(x) || s.blocked.includes(k) || s.clues[p]?.includes(k)) continue
      if (s.fixed[i] === -1 || s.fixed[i] === x) visit([...row, x])
    }
  }
  visit([])
  return possible
}
export const choices = (s: State, p: number) => [
  ...s.clues[p]!.filter((k) => allowed(s, k)).map((k) => move('report', k)),
  ...range(16)
    .filter((k) => allowed(s, k) && !s.clues[p]!.includes(k))
    .map((k) => move('cut', k)),
]
export const engine = round<State>({
  setup(n, rng, o) {
    const code = shuffle(rng, range(4))
    const clues = shuffle(
      rng,
      range(16).filter((k) => code[k >> 2] !== k % 4),
    )
    const blocked = clues.splice(0, 3)
    return {
      ...start(n, '每排仅一条安全线，四排号码互不相同'),
      code,
      blocked,
      clues: range(n).map((i) => clues.filter((_, j) => j % n === i)),
      fixed: range(4).fill(-1),
      clock: o.tight ? 8 : 11,
      lives: 2,
    }
  },
  defaults: { tight: false },
  view: (s, p) => ({ ...s, code: [], clues: s.clues.map((c, i) => (p === i ? c : [])) }),
  moves: choices,
  apply(s, p, a) {
    const i = a.at >> 2,
      x = a.at % 4
    s.clock--
    if (a.type === 'report') {
      s.blocked.push(a.at)
      s.news = p + 1 + ' 号情报 · ' + wire(a.at)
    } else if (x === s.code[i]) {
      s.fixed[i] = x
      s.scores = s.scores.map((v) => v + 10)
      s.news = 'ABCD'[i] + ' 排已安全，排除其他排的 ' + (x + 1) + ' 号线'
    } else {
      s.blocked.push(a.at)
      s.lives--
      s.news = '电流过载！' + wire(a.at)
    }
    if (!s.fixed.includes(-1)) return team(s, true, '四路电流已隔离，星港安全！')
    if (!s.clock || !s.lives) return team(s, false, s.lives ? '倒计时结束，任务失败' : '保险丝耗尽，任务失败')
    next(s)
  },
  rate(s, p, a) {
    const pool = solutions(s, p)
    if (a.type === 'report') return s.clock <= s.fixed.filter((i) => i < 0).length ? -10 : 7
    return (10 * pool.filter((row) => row[a.at >> 2] === a.at % 4).length) / pool.length
  },
})
