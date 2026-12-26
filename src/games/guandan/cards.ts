import { range } from '../shared/round'

// 牌号保留副本序号。每副按黑桃、红心、梅花、方块、两王排列。
export const faces = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '小王', '大王']
export const suit = (c: number) => Math.floor((c % 54) / 13)
export const rank = (c: number) => (c % 54 >= 52 ? (c % 54) - 39 : (c % 54) % 13)
export const wild = (c: number, level: number) => suit(c) === 1 && rank(c) === level
export const label = (c: number) => (['♠', '♥', '♣', '♦', ''][suit(c)] ?? '') + faces[rank(c)]
export const power = (r: number, l: number) => (r >= 13 ? r + 1 : r === l ? 13 : r)
export function sorted(cards: number[], level: number) {
  return cards.slice().sort((a, b) => power(rank(b), level) - power(rank(a), level) || suit(a) - suit(b) || a - b)
}

export type Pattern = { kind: string; value: number; bomb: number; cards: number[] }
export const beats = (a: Pattern, b: Pattern | null) =>
  !b || a.bomb > b.bomb || (a.bomb === b.bomb && a.kind === b.kind && a.value > b.value)

// 枚举点数组合而非手牌子集。校验传入整组选牌，提示则传入完整手牌。
export function patterns(cards: number[], level: number, exact = false): Pattern[] {
  const out: Pattern[] = []
  const natural = range(15).map(() => [] as number[]),
    hearts: number[] = []
  for (const c of cards) {
    if (wild(c, level)) hearts.push(c)
    else natural[rank(c)]!.push(c)
  }
  const can = (len: number) => (exact ? cards.length === len : cards.length >= len)
  function add(kind: string, value: number, bomb: number, needs: number[], color = -1) {
    const taken: number[] = []
    let used = 0
    for (let i = 0; i < needs.length; i += 2) {
      const r = needs[i]!,
        n = needs[i + 1]!
      const pile = natural[r]!
      const group = color < 0 ? pile : pile.filter((c) => suit(c) === color)
      const missing = Math.max(0, n - group.length)
      if (missing && (r >= 13 || used + missing > hearts.length)) return
      for (let j = 0; j < Math.min(group.length, n); j++) taken.push(group[j]!)
      for (let j = 0; j < missing; j++) taken.push(hearts[used++]!)
    }
    out.push({ kind, value, bomb, cards: taken })
  }
  if (can(1)) for (const c of cards) out.push({ kind: '单张', value: power(rank(c), level), bomb: 0, cards: [c] })
  for (let r = 0; r < 15; r++) {
    const v = power(r, level)
    if (can(2) && (natural[r]!.length || r === level)) add('对子', v, 0, [r, 2])
    if (r >= 13) continue
    if (can(3)) add('三张', v, 0, [r, 3])
    if (can(5) && natural[r]!.length + hearts.length >= 3) {
      for (let pair = 0; pair < 15; pair++) if (pair !== r) add('三带二', v, 0, [r, 3, pair, 2])
    }
    for (let n = 4; n <= 10; n++) if (can(n)) add(n + ' 炸', v, n, [r, n])
  }
  // A 只在最左或最右，不能跨 K、A、2。
  for (const [len, times, kind] of [
    [5, 1, '顺子'],
    [3, 2, '三连对'],
    [2, 3, '钢板'],
  ] as const) {
    if (!can(len * times)) continue
    for (let start = -1; start <= 13 - len; start++) {
      const needs = range(len).flatMap((j) => [(start + j + 13) % 13, times])
      add(kind, start, 0, needs)
      if (len === 5) for (let color = 0; color < 4; color++) add('同花顺', start, 5.5, needs, color)
    }
  }
  if (can(4)) add('四王炸', 0, 99, [13, 2, 14, 2])
  return out
}
export function identify(cards: number[], level: number, last: Pattern | null) {
  return (
    patterns(cards, level, true)
      .filter((x) => beats(x, last))
      .sort((a, b) => b.bomb - a.bomb || b.value - a.value)[0] ?? null
  )
}
