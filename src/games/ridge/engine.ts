import { rollDie } from '../core/rng'
import { start, round, move, next, finish, type Round } from '../shared/round'
export interface State extends Round {
  pitch: number
  dice: number[]
  gust: number
  risk: number
  lap: number
}
export const distance = (s: State, x: number) => x + (s.pitch && s.pitch % 2 === x % 2 ? 2 : 0)
export const engine = round<State>({
  setup: (n) => ({ ...start(n, '从山脚出发，在 12、24、36 米架营'), pitch: 0, dice: [], gust: 0, risk: 0, lap: 1 }),
  moves: (s) =>
    s.dice.length ? [move('climb', 0), move('climb', 1)] : s.pitch ? [move('roll'), move('camp')] : [move('roll')],
  apply(s, p, a, rng) {
    if (a.type === 'roll') {
      s.dice = [rollDie(rng), rollDie(rng)]
      s.gust = rollDie(rng)
      if (s.gust > s.risk) {
        s.news = '风骰 ' + s.gust + '，安全通过！选择一条路线'
        return
      }
      s.news = '风骰 ' + s.gust + '，滑回营地，没有上升'
    } else if (a.type === 'climb') {
      const x = s.dice[a.at]!
      s.pitch += distance(s, x)
      s.risk = Math.min(6, s.risk + (x >= 5 ? 2 : 1))
      s.dice = []
      s.news = '暂时领先营地 ' + s.pitch + ' 米，风力升至 ' + s.risk
      if (s.scores[p]! + s.pitch < 42) return
      s.scores[p] = 42
      s.pitch = 0
      return finish(s, p + 1 + ' 号率先登顶！')
    } else {
      const old = s.scores[p]!
      const bonus = Math.floor((old + s.pitch) / 12) > Math.floor(old / 12) ? 2 : 0
      s.scores[p] = Math.min(42, old + s.pitch + bonus)
      s.news = '营地上移 ' + s.pitch + ' 米' + (bonus ? '，借索道再前进 2 米' : '')
      s.pitch = 0
      if (s.scores[p] === 42) return finish(s, '搭上索道，率先抵达山顶！')
    }
    s.pitch = s.risk = 0
    s.dice = []
    next(s)
    if (!s.turn) {
      if (s.lap === 12) finish(s, '日落封山，比较营地高度')
      else s.lap++
    }
  },
  rate(s, _p, a) {
    if (a.type === 'climb') {
      const x = s.dice[a.at]!
      return distance(s, x) - (x >= 5 ? 0.8 : 0)
    }
    return a.type === 'camp' ? 0 : 5 - (s.risk * (s.pitch + 5)) / 6
  },
})
