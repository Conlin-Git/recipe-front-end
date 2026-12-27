import { shuffle } from '../core/rng'
import { range, start, finish, next, round, move, type Move, type Round, type Rng } from '../shared/round'
import { blank, board, groups, landscape, legal, names, surface, type Cell } from './land'
import { allowed, full, patterns, value, type Card } from './animals'

export interface State extends Round {
  fields: Cell[][]
  cards: Card[][]
  bag: number[]
  deck: number[]
  stock: number[][]
  market: number[]
  hand: number[]
  taken: boolean
  adopted: boolean
  final: boolean
  lap: number
  islands: boolean
  spirits: boolean
  wetland?: 2 | 3
  migration?: true
}
export const sum = (xs: number[]) => xs.reduce((a, x) => a + x, 0)
export const cubes = (s: State, p: number) => s.cards[p]!.reduce((n, c) => n + c.count, 0)
// 两种奖励都随当前版图变化。第三格水、两片廊道连通，都会撤回原先的分数。
export function habitats(s: State, field: Cell[]) {
  const edges = board(field).edges
  const wetland = s.wetland
    ? field.filter((cell, i) => {
        const top = surface(cell)
        return (top === 1 || top === 2) && edges[i]!.filter((j) => surface(field[j]!) === 0).length === 2
      }).length * s.wetland
    : 0
  const migration = s.migration ? groups(field, (c) => c.cube).filter((n) => n >= 3).length * 3 : 0
  return { wetland, migration, score: wetland + migration }
}
export function habitatDelta(s: State, field: Cell[], i: number, tile?: number) {
  if (tile == null ? !s.migration : !s.wetland) return 0
  const trial = field.slice()
  const cell = field[i]!
  trial[i] = tile == null ? { ...cell, cube: true } : { ...cell, stack: [...cell.stack, tile] }
  return habitats(s, trial).score - habitats(s, field).score
}
export const total = (s: State, p: number) => {
  const f = s.fields[p]!
  return sum(landscape(f)) + sum(s.cards[p]!.map((c) => value(c, f))) + habitats(s, f).score
}
export const needSpirit = (s: State, p: number) => s.spirits && !s.cards[p]!.some((c) => c.id >= 32)
export const suns = (s: State) =>
  [40, 70, 90, 110, 130, 140, 150, 160].filter((t) => s.scores[0]! >= t).length + (s.islands ? 0 : 1) + (s.spirits ? 1 : 2)
function moves(s: State, p: number) {
  const field = s.fields[p]!,
    cards = s.cards[p]!,
    list: Move[] = []
  if (needSpirit(s, p)) return [move('spirit', 32), move('spirit', 33)]
  if (!s.adopted && cards.filter((c) => !full(c)).length < 4)
    for (const [i, id] of s.market.entries()) if (id >= 0) list.push(move('take', i))
  for (const [j, c] of cards.entries())
    if (!full(c)) for (const i of field.keys()) if (allowed(field, c.id, i)) list.push(move('settle', j * 32 + i))
  if (!s.taken) {
    for (const [i, row] of s.stock.entries()) if (row.length === 3) list.push(move('draft', i))
  } else if (s.hand.length) {
    for (const [j, t] of s.hand.entries())
      for (const [i, c] of field.entries()) if (legal(c, t)) list.push(move('place', j * 32 + i))
  } else {
    list.push(move('end'))
    if (!s.adopted && s.fields.length === 1 && s.deck.length) for (const i of s.market.keys()) list.push(move('replace', i))
  }
  return list
}
function scoreEnd(s: State) {
  const best = Math.max(...s.scores),
    top = range(s.fields.length).filter((i) => s.scores[i] === best)
  const count = Math.max(...top.map((p) => cubes(s, p)))
  finish(
    s,
    s.fields.length === 1 ? best + ' 分 · ' + suns(s) + ' 枚太阳' : '最佳景观 ' + best + ' 分',
    top.filter((i) => cubes(s, i) === count),
  )
}
function refill(s: State) {
  for (const i of s.market.keys()) if (s.market[i] === -1 && s.deck.length) s.market[i] = s.deck.pop()!
  for (const i of s.stock.keys()) {
    if (s.fields.length === 1) s.stock[i] = []
    if (!s.stock[i]!.length) {
      if (s.bag.length < 3) {
        s.final = true
        continue
      }
      s.stock[i] = s.bag.splice(-3)
    }
  }
}
function setup(n: number, rng: Rng, o: Record<string, unknown>): State {
  const islands = o.islands === true,
    spots = n === 1 ? 3 : 5
  const s: State = {
    ...start(n, '任选一组三枚地形，可穿插收养和安置'),
    islands,
    spirits: o.spirits === true,
    ...(o.extVersion === 1 && (o.xWetland === 2 || o.xWetland === 3) ? { wetland: o.xWetland } : {}),
    ...(o.extVersion === 1 && o.xMigration === true ? { migration: true } : {}),
    lap: 1,
    final: false,
    fields: range(n).map(() => blank(islands)),
    cards: range(n).map(() => []),
    bag: shuffle(
      rng,
      [23, 19, 19, 21, 23, 15].flatMap((count, t) => range(count).fill(t)),
    ),
    deck: shuffle(rng, range(32)),
    stock: range(spots).map(() => []),
    market: range(spots).fill(-1),
    hand: [],
    taken: false,
    adopted: false,
  }
  refill(s)
  s.scores = range(n).map(p => total(s, p))
  return s
}
export const engine = round<State>({
  defaults: { islands: false, spirits: false },
  setup,
  moves,
  view: (s) => ({ ...s, bag: s.bag.map(() => -1), deck: s.deck.map(() => -1) }),
  apply(s, p, a) {
    const field = s.fields[p]!,
      cards = s.cards[p]!,
      i = a.at % 32,
      j = Math.floor(a.at / 32)
    if (a.type === 'draft') {
      s.hand = s.stock[i]!
      s.stock[i] = []
      s.taken = true
      s.news = '取走 ' + s.hand.map((t) => names[t]).join(' · ')
    } else if (a.type === 'place') {
      const t = s.hand.splice(j, 1)[0]!
      field[i]!.stack.push(t)
      s.news = names[t] + ' · 第 ' + (i + 1) + ' 格'
    } else if (a.type === 'take' || a.type === 'spirit') {
      const id = a.type === 'take' ? s.market[i]! : a.at
      cards.push({ id, count: 0 })
      if (a.type === 'take') {
        s.adopted = true
        s.market[i] = -1
      }
      s.news = '收下 ' + patterns[id]!.name
    } else if (a.type === 'settle') {
      cards[j]!.count++
      field[i]!.cube = true
      s.news = patterns[cards[j]!.id]!.name + ' 落户' + (full(cards[j]!) ? ' · 卡片完成' : '')
    } else {
      if (a.type === 'replace') s.market[i] = -1
      if (field.filter((c) => !c.stack.length).length <= 2) s.final = true
      refill(s)
      s.adopted = false
      s.taken = false
      next(s)
      if (s.turn === 0) {
        if (s.final) {
          scoreEnd(s)
          return
        }
        s.lap++
      }
      s.news = s.final ? '最后一轮 · 补齐回合' : '取三枚地形，可穿插安置动物'
    }
    s.scores[p] = total(s, p)
  },
  rate(s, p, a, d) {
    const f = s.fields[p]!
    if (a.type === 'settle') return 100 + habitatDelta(s, f, a.at % 32)
    if (a.type === 'take') {
      const id = s.market[a.at]!
      return f.some((_, i) => allowed(f, id, i)) ? 80 : s.taken && !s.hand.length ? 8 : 0
    }
    if (a.type === 'draft') return 6 + new Set(s.stock[a.at]).size
    if (a.type === 'place') {
      const i = a.at % 32,
        t = s.hand[Math.floor(a.at / 32)]!
      const trial = f.slice()
      trial[i] = { cube: false, stack: [...f[i]!.stack, t] }
      const nearby = board(f).edges[i]!
      const scenic = nearby.filter((k) => surface(f[k]!) === t).length
      const habitat = s.cards[p]!.some((c) => !full(c) && [i, ...nearby].some((k) => allowed(trial, c.id, k)))
      const extra = s.wetland ? habitats(s, trial).wetland - habitats(s, f).wetland : 0
      return 10 + scenic + Number(habitat) * 9 + extra + (d === 'hard' ? sum(landscape(trial)) - sum(landscape(f)) : 0)
    }
    return a.type === 'end' ? 2 : 1
  },
})
