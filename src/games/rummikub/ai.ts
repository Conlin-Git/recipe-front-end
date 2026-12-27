/**
 * 三档 AI。只看自己的手牌、桌面和各家张数。
 * 轻松：只会摆手里现成的组，再往桌面牌组上接单张。
 * 普通：每次拆开桌面上的一组，和手牌重新拼，直到没有便宜可占。
 * 大师：整个桌面一起重排，找能打出最多张的摆法；百搭换不来足够多的牌时先留着。
 */
import type { Difficulty, Seat } from '../core/types'
import { arrange, isJoker, canRearrange, lockedBy, threshold, openingPoints, readSet, type RummiAction, type RummiState, sumPips } from './rules'
import { type Goal, type Solution, solve } from './solver'

type Sets = readonly number[][]
/** 大师一步的总节点数上限 */
const BUDGET = 500_000

export function think(s: RummiState, seat: Seat, difficulty: Difficulty): RummiAction {
  if (s.phase === 'rest') return { type: 'ready' }
  const hand = s.hands[seat]!
  const frozen = s.locks?.length ? s.table.filter(set => lockedBy(s, set[0]!) !== undefined) : []
  const free = frozen.length ? s.table.filter(set => !frozen.includes(set)) : s.table
  const allow = canRearrange(s, seat)
  const table = !allow ? open(s, hand, difficulty) : difficulty === 'easy' ? append(free, hand) : difficulty === 'normal' ? patch(free, hand) : master(frozen.length ? { ...s, table: free } : s, seat)
  if (!table) return s.left ? { type: 'draw' } : { type: 'pass' }
  if (allow && frozen.length) table.push(...frozen)
  const reserve = s.reserves?.[seat] ? table.findIndex(set => set.every(t => hand.includes(t))) : -1
  return { type: 'play', table, ...(reserve >= 0 ? { reserve } : {}) }
}

// ---------------- 破冰 ----------------
/** 只用手牌凑满 30 分：先按张数最多摆，点数不够再按点数最高摆 */
function open(s: RummiState, hand: readonly number[], difficulty: Difficulty): number[][] | null {
  const plain = hand.filter((t) => !isJoker(t))
  // 大师先试不用百搭；其他档有百搭就用
  const tries = difficulty === 'hard' && plain.length < hand.length ? [plain, hand] : [hand]
  for (const tiles of tries) for (const by of difficulty === 'easy' ? ['count'] as const : ['count', 'points'] as const) {
    const found = solve([], tiles, { by, face: true })
    if (found?.played.length && openingPoints([], found.sets) >= threshold(s, s.turn)) return [...s.table, ...found.sets]
  }
  return null
}

// ---------------- 轻松 ----------------
function append(table: Sets, hand: readonly number[]): number[][] | null {
  const fresh = solve([], hand, { by: 'count' })?.sets ?? [], used = new Set(fresh.flat()), next = [...table.map((x) => [...x]), ...fresh]
  for (const t of hand) {
    if (used.has(t) || isJoker(t)) continue
    const i = next.findIndex((set) => { const after = arrange([...set, t]); return readSet(after).ok && keepsOrder(set, after) })
    if (i < 0) continue
    next[i] = arrange([...next[i]!, t])
    used.add(t)
  }
  return used.size ? next : null
}
/** 只接在两端：原来的牌相对顺序不变，而且仍然连在一起 */
const keepsOrder = (set: readonly number[], after: readonly number[]) => after.join().includes(set.join())

// ---------------- 普通 ----------------
function patch(table: Sets, hand: readonly number[]): number[][] | null {
  let next = table.map((x) => [...x]), left = [...hand], moved = false
  const goal: Goal = { by: 'count', nodes: 20_000 }
  for (;;) {
    let best: { at: number; found: Solution } | null = null
    for (let at = -1; at < next.length; at++) {
      const found = solve(at < 0 ? [] : next[at]!, left, goal)
      if (found?.played.length && (!best || better(found, best.found))) best = { at, found }
    }
    if (!best) break
    const { at, found } = best, gone = new Set(found.played)
    next = at < 0 ? [...next, ...found.sets] : place(next, [...next.filter((_, i) => i !== at), ...found.sets])
    left = left.filter((t) => !gone.has(t))
    moved = true
  }
  return moved ? next : null
}
const better = (a: Solution, b: Solution) => a.played.length > b.played.length || (a.played.length === b.played.length && sumPips(a.played) > sumPips(b.played))

// ---------------- 大师 ----------------
function master(s: RummiState, seat: Seat): number[][] | null {
  const hand = s.hands[seat]!, plain = hand.filter((t) => !isJoker(t)), jokers = hand.length - plain.length
  let tiles = hand, best = solve(s.table.flat(), hand, { by: 'count' })
  if (!best?.played.length) return null
  if (jokers && best.played.length < hand.length) {
    // 百搭留在手里收局时要罚 30 分，有人快出完或牌池见底时就不留了
    const near = Math.min(...s.counts.filter((_, i) => i !== seat)), hurry = near <= 4 || s.left <= s.counts.length * 2
    const saved = solve(s.table.flat(), plain, { by: 'count' }), spent = best.played.filter(isJoker).length
    const extra = best.played.length - (saved?.played.length ?? 0) - spent
    if (!hurry && spent && saved && extra < spent * 2) { tiles = plain; best = saved }
    if (!best.played.length) return null
  }
  return calm(s.table, tiles, best)
}
/**
 * 同样多的牌往往有很多种摆法，挑一种动得最少的：成批锁住桌面上的组，锁住后仍能打出同样多的就不拆它们。
 */
export function calm(table: Sets, hand: readonly number[], best: Solution): number[][] {
  let budget = BUDGET - best.nodes, free = table.map((x) => x), found = best
  const locked: number[][] = []
  for (let size = free.length; size >= 1 && budget > 0; size = size === 1 ? 0 : Math.ceil(size / 2)) {
    for (let i = 0; i < free.length && budget > 0;) {
      const rest = [...free.slice(0, i), ...free.slice(i + size)], again = solve(rest.flat(), hand, { by: 'count', nodes: budget })
      budget -= again?.nodes ?? 0
      if (again && !better(best, again)) { locked.push(...free.slice(i, i + size)); free = rest; found = again } else i += size
    }
  }
  return place(table, [...locked, ...found.sets])
}
/** 摆回桌面：每一组尽量留在原来那组的位置上，新组接在最后 */
export function place(before: Sets, sets: Sets): number[][] {
  const owner = new Map(before.flatMap((set, i) => set.map((t) => [t, i] as const))), slots = before.map((): number[] | null => null), extra: number[][] = []
  const wish = sets.map((set) => {
    const votes = new Map<number, number>()
    for (const t of set) { const i = owner.get(t); if (i !== undefined) votes.set(i, (votes.get(i) ?? 0) + 1) }
    return { set, votes: [...votes].sort((a, b) => b[1] - a[1] || a[0] - b[0]) }
  }).sort((a, b) => (b.votes[0]?.[1] ?? 0) - (a.votes[0]?.[1] ?? 0))
  for (const { set, votes } of wish) {
    const at = votes.find(([i]) => !slots[i])?.[0]
    if (at === undefined) { extra.push([...set]); continue }
    const old = before[at]!, same = old.length === set.length && set.every((t) => old.includes(t))
    slots[at] = [...(same ? old : set)]
  }
  return [...slots.filter((x): x is number[] => !!x), ...extra]
}
