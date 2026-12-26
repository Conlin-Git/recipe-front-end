import { start, range, move, round, neighbours, finish, next, type Round } from '../shared/round'
export interface State extends Round {
  units: number[]
  ammo: number[]
}
export const forts = [3, 5, 10, 12]
export function owner(x: number) {
  return x > 0 ? 0 : x < 0 ? 1 : -1
}
const friendly = (s: State, p: number, i: number) => neighbours(i, 4).filter((j) => owner(s.units[j]!) === p)
export function orders(s: State, p: number) {
  return range(16).flatMap((i) => {
    const x = s.units[i]!,
      friends = friendly(s, p, i)
    if (owner(x) === p) return Math.abs(x) < 3 ? [move('reinforce', i)] : []
    if (!x) return friends.length ? [move('march', i)] : []
    const actions = []
    if (friends.length) actions.push(move('hit', i))
    if (s.ammo[p] && !friends.length) actions.push(move('fire', i))
    return actions
  })
}
export const engine = round<State>({
  setup(n) {
    const units = range(16).fill(0)
    units[0] = 2
    units[15] = -2
    return { ...start(n, '红方从左上出发，蓝方从右下出发'), units, ammo: [2, 2] }
  },
  moves: orders,
  apply(s, p, a) {
    const i = a.at,
      side = p ? -1 : 1,
      old = s.units[i]!
    const power = friendly(s, p, i).length >= 2 ? 2 : 1
    if (a.type === 'fire') {
      s.ammo[p]!--
      s.units[i]! += side
      s.news = '远射命中，目标损失一队'
    } else if (a.type === 'hit') {
      s.units[i] = Math.abs(old) <= power ? side : old + power * side
      s.news = (power === 2 ? '夹击' : '突袭') + (owner(s.units[i]!) === p ? '成功，占领阵地' : '削弱敌军')
    } else {
      s.units[i]! += side
      s.news = a.type === 'march' ? '占领空地，展开新的战线' : '工厂增援一队'
    }
    s.scores = [0, 1].map((k) => s.units.reduce((sum, x, j) => sum + (owner(x) === k ? (forts.includes(j) ? 3 : 1) : 0), 0))
    next(s)
    if (!s.units.some((x) => owner(x) === s.turn)) return finish(s, '战场已肃清', [p])
    if (s.step === 32 || !orders(s, s.turn).length) finish(s, '停战号响，按控制的据点和地块结算')
  },
  rate(s, p, a) {
    const i = a.at,
      v = Math.abs(s.units[i]!),
      prize = forts.includes(i) ? 3 : 1
    const near = friendly(s, 1 - p, i).length
    if (a.type === 'hit') return v <= (friendly(s, p, i).length >= 2 ? 2 : 1) ? 5 * prize : 1.5 * prize
    if (a.type === 'fire') return v === 1 ? 2 * prize : 0
    if (a.type === 'reinforce') return near ? (prize * 1.4) / v : 0
    return 3 * prize + near * 0.25
  },
})
