import { start, range, move, round, neighbours, finish, next, type Round } from '../shared/round'
export interface State extends Round {
  units: number[]
  ammo: number[]
  supply?: number
  works?: boolean[]
}
export const forts = [3, 5, 10, 12]
export function owner(x: number) {
  return x > 0 ? 0 : x < 0 ? 1 : -1
}
const friendly = (s: State, p: number, i: number) => neighbours(i, 4).filter((j) => owner(s.units[j]!) === p)
export function supplyPath(s: State, i: number): number[] {
  const army = owner(s.units[i]!)
  if (!s.supply || army < 0 || !forts.includes(i)) return []
  const base = army ? 15 : 0
  const seen = new Set([i]), queue = [[i]]
  for (const path of queue) {
    const tail = path[path.length - 1]!
    if (tail === base) return path.reverse()
    for (const j of friendly(s, army, tail)) {
      if (!seen.has(j)) { seen.add(j); queue.push([...path, j]) }
    }
  }
  return []
}
export const valueAt = (s: State, i: number) => forts.includes(i) ? 3 + (supplyPath(s, i).length ? s.supply! : 0) : 1
const total = (s: State, k: number) => s.units.reduce((sum, x, j) => sum + (owner(x) === k ? valueAt(s, j) : 0), 0)
export function orders(s: State, p: number) {
  return range(16).flatMap((i) => {
    const x = s.units[i]!,
      friends = friendly(s, p, i)
    if (owner(x) === p) {
      const build = s.works?.[p] && s.ammo[p] && Math.abs(x) === 1 && forts.includes(i)
      return build ? [move('reinforce', i), move('build', i)] : Math.abs(x) < 3 ? [move('reinforce', i)] : []
    }
    if (!x) return friends.length ? [move('march', i)] : []
    const actions = []
    if (friends.length) actions.push(move('hit', i))
    if (s.ammo[p] && !friends.length) actions.push(move('fire', i))
    return actions
  })
}
export const engine = round<State>({
  setup(n, _rng, o) {
    const units = range(16).fill(0)
    units[0] = 2
    units[15] = -2
    const s: State = { ...start(n, '红方从左上出发，蓝方从右下出发'), units, ammo: [2, 2],
      ...(o.extVersion === 1 && (o.xSupplyChain === 1 || o.xSupplyChain === 2) ? { supply: o.xSupplyChain } : {}),
      ...(o.extVersion === 1 && o.xFieldWorks === true ? { works: [true, true] } : {}) }
    s.scores = [total(s, 0), total(s, 1)]
    return s
  },
  moves: orders,
  apply(s, p, a) {
    const i = a.at,
      side = p ? -1 : 1,
      old = s.units[i]!
    const power = friendly(s, p, i).length >= 2 ? 2 : 1
    if (a.type === 'build') {
      s.works![p] = false
      s.ammo[p]!--
      s.units[i] = side * 3
      s.news = '拆炮筑垒，消耗一枚炮弹增至三队'
    } else if (a.type === 'fire') {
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
    s.scores = [total(s, 0), total(s, 1)]
    next(s)
    if (!s.units.some((x) => owner(x) === s.turn)) return finish(s, '战场已肃清', [p])
    if (s.step === 32 || !orders(s, s.turn).length) finish(s, '停战号响，按控制的据点和地块结算')
  },
  rate(s, p, a) {
    const i = a.at,
      v = Math.abs(s.units[i]!),
      prize = valueAt(s, i)
    const near = friendly(s, 1 - p, i).length
    if (a.type === 'build') return (near ? 2.5 : .8) * prize
    // 预估夺点、断线或接回据点的实际分差。
    const capture = a.type === 'march' || (a.type === 'hit' && v <= (friendly(s, p, i).length >= 2 ? 2 : 1))
    if (s.supply && (capture || (a.type === 'fire' && v === 1))) {
      const next = { ...s, units: [...s.units] }
      next.units[i] = capture ? (p ? -1 : 1) : 0
      return 3 * (total(next, p) - total(s, p)) + 2 * (total(s, 1 - p) - total(next, 1 - p))
    }
    if (a.type === 'hit') return capture ? 5 * prize : 1.5 * prize
    if (a.type === 'fire') return v === 1 ? 2 * prize : 0
    if (a.type === 'reinforce') return near ? (prize * 1.4) / v : 0
    return 3 * prize + near * 0.25
  },
})
