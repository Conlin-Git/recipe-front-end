import { shuffle, rollDie } from '../core/rng'
import { round, range, next, start, finish, move, type Round } from '../shared/round'

export const crew = ['白兔', '狸猫', '松鼠', '乌龟', '小鹿', '狐狸']
export const powers = [
  '冲刺多走两步',
  '追平时偷跑两步',
  '经过补给再加一点体力',
  '慢跑多走两步',
  '基础点数为 1 时多走三步',
  '跟跑多走两步',
]
export const tactics = ['慢跑', '跟跑', '冲刺']
export interface State extends Round {
  runners: number[]
  energy: number[]
  pace: number
  lap: number
}
export function stride(s: State, p: number, a: number) {
  const id = s.runners[p]!,
    pos = s.scores[p]!,
    gap = Math.max(...s.scores) - pos
  const boost = a === 0 ? (id === 3 ? 2 : 0) : a === 1 ? Math.min(4, gap) + (id === 5 ? 2 : 0) : id === 0 ? 7 : 5
  let steps = s.pace + boost + (id === 4 && s.pace === 1 ? 3 : 0)
  if (id === 1 && s.scores.includes(pos + steps)) steps += 2
  return steps
}
export const engine = round<State>({
  setup(n, rng) {
    return {
      ...start(n, '接力赛起跑！每过十格补充体力'),
      runners: shuffle(rng, range(6)).slice(0, n),
      energy: range(n).fill(3),
      pace: rollDie(rng, 4),
      lap: 1,
    }
  },
  moves: (s, p) =>
    range(3)
      .filter((a) => a <= s.energy[p]!)
      .map((a) => move('run', a)),
  apply(s, p, a, rng) {
    const steps = stride(s, p, a.at),
      before = s.scores[p]!
    s.scores[p]! += steps
    const supplies = Math.floor(s.scores[p]! / 10) > Math.floor(before / 10)
    s.energy[p] = Math.min(5, s.energy[p]! + (a.at === 0 ? 2 : -a.at) + (supplies ? (s.runners[p] === 2 ? 2 : 1) : 0))
    s.news = crew[s.runners[p]!] + ' ' + tactics[a.at] + ' ' + steps + ' 步' + (supplies ? '，经过补给站' : '')
    next(s)
    if (!s.turn) {
      if (Math.max(...s.scores) >= 40) return finish(s, '本轮冲线，跑得最远的选手获胜')
      s.lap++
      s.pace = rollDie(rng, 4)
    }
  },
  rate(s, p, a) {
    const d = stride(s, p, a.at)
    return d + (s.scores[p]! + d >= 40 ? 4 : a.at === 0 && s.energy[p]! <= 2 ? 3.5 : -a.at)
  },
})
