import type { Difficulty } from '../core/types'
import { bonusTags, choices, counts, discardable, pattern, quads, remaining, suit, winning, type Action, type Player, type State } from './rules'
import { joker, type Options } from './settings'

function keep(hand: number[], t: number, o: Options) {
  if (joker(o, t)) return 100
  const c = counts(hand)
  let value = (c[t]! - 1) * 5
  if (t < 27) {
    for (const d of [-2, -1, 1, 2]) if (suit(t + d) === suit(t) && c[t + d]) value += 4 - Math.abs(d)
    if ([0, 8].includes(t % 9)) value--
  }
  return value
}

export function recommended(p: Player, o: Options) {
  const groups = [0, 1, 2].map(k => p.hand.filter(t => suit(t) === k)).filter(g => g.length >= 3)
  groups.sort((a, b) => a.length - b.length)
  const tiles = groups[0]!.sort((a, b) => keep(p.hand, a, o) - keep(p.hand, b, o)).slice(0, 3)
  const left = [...p.hand]
  return tiles.map(t => {
    const i = left.indexOf(t)
    left[i] = -1
    return i
  })
}

export function bot(s: State, i: number, difficulty: Difficulty, rng: () => number): Action {
  const p = s.players[i]!, o = s.options, easy = difficulty === 'easy'
  if (s.phase === 'exchange') return { type: 'exchange', tiles: recommended(p, o).map(j => p.hand[j]!) }
  if (s.phase === 'lack') {
    const cost = (k: number) => p.hand.reduce((v, t) => v + (suit(t) === k ? 1 + keep(p.hand, t, o) / 30 : 0), 0)
    return { type: 'lack', suit: [0, 1, 2].sort((a, b) => cost(a) - cost(b))[0]! }
  }
  if (s.phase === 'reply') {
    const list = choices(s, i)
    if (list[0]?.type === 'hu') return list[0]
    const pairs = counts(p.hand).filter(n => n >= 2).length
    if (!p.melds.length && pairs >= 5 && (o.region === 'sichuan' || o.seven)) return { type: 'pass' }
    return list.length && (!easy || rng() < .6) ? list[0]! : { type: 'pass' }
  }
  if (winning(s, i, true)) return { type: 'hu' }
  const quad = quads(s, p)[0]
  if (quad !== undefined) return { type: 'quad', tile: quad }
  const allowed = [...new Set(p.hand)].filter(t => discardable(s, p, t))
  const visible = counts([...p.hand, ...s.wonTiles, ...s.players.flatMap(q => [...q.river, ...q.melds.flatMap(m => m.tiles)])])
  function cost(t: number) {
    let value = keep(p.hand, t, o) + rng() * (easy ? 9 : 1)
    if (difficulty === 'hard') {
      // 优先多面听。只减去自己和桌面上看得见的牌。
      const hand = [...p.hand]
      hand.splice(hand.indexOf(t), 1)
      for (let j = o.region === 'guangdong' && o.style === 'short' ? 9 : 0; j < (o.region === 'sichuan' ? 27 : 34); j++) {
        if (visible[j]! >= 4) continue
        const win = pattern({ ...p, hand }, o, j, i, false)
        if (win) {
          const extra = bonusTags(p, o, j, true, remaining(s) - 1).length
          value -= (4 - visible[j]!) * (12 + Math.min(o.cap, win.fan + extra))
        }
      }
    }
    return value
  }
  return { type: 'discard', tile: allowed.map(t => ({ t, cost: cost(t) })).sort((a, b) => a.cost - b.cost)[0]!.t }
}
