import { rngFrom, shuffle, rollDie } from '../core/rng'
import { round, range, next, start, finish, move, type Move, type Rng, type Round } from '../shared/round'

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
  bend?: boolean
  wind?: { bonus: number; eligible: boolean[]; used: boolean[] }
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
export const canWind = (s: State, p: number) => !!(s.wind?.eligible[p] && !s.wind.used[p] && s.energy[p])
export function route(s: State, p: number, tactic: number, wind = false) {
  const before = s.scores[p]!
  const steps = stride(s, p, tactic) + (wind ? s.wind!.bonus : 0)
  const end = before + steps
  const crossed = Math.floor(end / 10) > Math.floor(before / 10)
  const supplies = crossed && !(s.bend && tactic === 2 && end < 40)
  const left = Math.min(5, s.energy[p]! + (tactic === 0 ? 2 : -tactic) + (supplies ? (s.runners[p] === 2 ? 2 : 1) : 0))
  return { steps, end, left, supplies }
}
const moves = (s: State, p: number) =>
  range(3)
    .filter((a) => a <= s.energy[p]!)
    .map((a) => move('run', a))
    .concat(canWind(s, p) ? [move('wind', 1)] : [])
function apply(s: State, p: number, a: Move, rng: Rng) {
  const wind = a.type === 'wind'
  const { steps, end, left, supplies } = route(s, p, a.at, wind)
  if (wind) s.wind!.used[p] = true
  s.scores[p] = end
  s.energy[p] = left
  s.news = crew[s.runners[p]!] + ' ' + (wind ? '借风跟跑' : tactics[a.at]) + ' ' + steps + ' 步' + (supplies ? '，经过补给站' : '')
  next(s)
  if (!s.turn) {
    if (Math.max(...s.scores) >= 40) return finish(s, '本轮冲线，跑得最远的选手获胜')
    if (s.wind) s.wind.eligible = s.scores.map(d => Math.max(...s.scores) - d >= 5)
    s.lap++
    s.pace = rollDie(rng, 4)
  }
}
function rate(s: State, p: number, a: Move) {
  const { steps: d, left } = route(s, p, a.at, a.type === 'wind')
  return d + (s.bend && !left ? -1.5 : 0) + (s.scores[p]! + d >= 40 ? 4 : a.at === 0 && s.energy[p]! <= 2 ? 3.5 : -a.at)
}
/** 大师档每种走法试跑几遍 */
const TRIALS = 60
/** 走了这一步以后，大家都按普通档的打法跑完，p 能分到多少胜场；再加一点点领先距离，免得必输时乱走 */
function trial(s: State, p: number, first: Move, seed: number) {
  const rng = rngFrom(seed)
  const t: State = { ...s, scores: [...s.scores], energy: [...s.energy], ...(s.wind ? { wind: { ...s.wind, eligible: [...s.wind.eligible], used: [...s.wind.used] } } : {}) }
  apply(t, p, first, rng)
  while (!t.end) {
    let best = -Infinity, go = first
    for (const a of moves(t, t.turn)) { const v = rate(t, t.turn, a) + rng(); if (v > best) { best = v; go = a } }
    apply(t, t.turn, go, rng)
  }
  const rest = Math.max(...t.scores.filter((_, i) => i !== p))
  return (t.end.winners.includes(p) ? 1 / t.end.winners.length : 0) + 0.004 * (t.scores[p]! - rest)
}
export const engine = round<State>({
  setup(n, rng, opts) {
    return {
      ...(opts.extVersion === 1 && opts.xBendStop === true ? { bend: true } : {}),
      ...(opts.extVersion === 1 && (opts.xSlipstream === 1 || opts.xSlipstream === 2) ? { wind: { bonus: opts.xSlipstream, eligible: Array<boolean>(n).fill(false), used: Array<boolean>(n).fill(false) } } : {}),
      ...start(n, '接力赛起跑！每过十格补充体力'),
      runners: shuffle(rng, range(6)).slice(0, n),
      energy: range(n).fill(3),
      pace: rollDie(rng, 4),
      lap: 1,
    }
  },
  moves,
  apply,
  rate,
  master(s, p, list, rng) {
    // 每种走法都用同一批骰子试跑到底，比谁赢得多
    const seeds = range(TRIALS).map(() => Math.floor(rng() * 2 ** 32))
    const won = list.map((a) => seeds.reduce((sum, seed) => sum + trial(s, p, a, seed), 0))
    return list[won.indexOf(Math.max(...won))]!
  },
})
