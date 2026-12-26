import { randInt } from '../core/rng'
import { round, start, next, finish, move, type Round } from '../shared/round'

export interface State extends Round {
  trip: number
  shells: number[]
  cargo: number
  buoy: boolean
  tide: number
}
export const engine = round<State>({
  setup: (n, rng) => ({
    ...start(n, '潮水正好，浅滩有浮标，深海藏着珍珠'),
    trip: 1,
    shells: [],
    cargo: 0,
    buoy: false,
    tide: randInt(rng, 6) + 1,
  }),
  moves: (s) => [move('shore'), move('dive'), ...(s.cargo ? [move('dock')] : [])],
  apply(s, p, a, rng) {
    let lost = false
    if (a.type !== 'dock') {
      const deep = a.type === 'dive'
      const shell = 1 + randInt(rng, 6)
      const double = s.shells.includes(shell)
      const value = (deep ? shell + 3 : 2) + (shell === s.tide ? 4 : 0)
      if (double && !s.buoy) lost = true
      else {
        s.buoy = double ? false : s.buoy || !deep
        s.shells.push(shell)
        s.cargo += value
        s.news = (double ? '用掉浮标 · ' : '') + '拾到 ' + shell + ' 号贝，船上增加 ' + value + ' 分'
        if (s.shells.length < 6) return
      }
    }
    const gain = lost ? 0 : s.cargo + (s.shells.length === 6 ? 8 : 0)
    s.scores[p]! += gain
    s.news = p + 1 + ' 号' + (lost ? '遇到重复贝，空船回港' : '带回 ' + gain + ' 分')
    s.shells = []
    s.cargo = 0
    s.buoy = false
    next(s)
    if (s.turn === 0) {
      if (s.trip === 4) return finish(s, '四趟远航结束，最高收获 ' + Math.max(...s.scores) + ' 分')
      s.trip++
      s.tide = 1 + randInt(rng, 6)
    }
  },
  rate(s, p, a) {
    const risk = s.buoy ? 0 : new Set(s.shells).size / 6
    if (a.type === 'dock') return s.trip === 4 && s.scores[p]! + s.cargo < Math.max(...s.scores) ? -30 : 0
    const extra = s.shells.length === 5 ? 8 : 0
    const value = a.type === 'shore' ? 2 + (!s.buoy && !extra ? 5.2 : 0) : 6.5
    return (value + extra + 0.67) * (1 - risk) - s.cargo * risk
  },
})
