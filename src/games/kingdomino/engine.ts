/** 多米诺王国引擎：选地块、拼地块、结算。 */
import { randInt, rngFrom, shuffle } from '../core/rng'
import type { GameEngine, GameEvent, Seat } from '../core/types'
import { chooseAction } from './ai'
import { mayPost } from './rules'
import { DOMINOES, isDomino, TERRAINS, type Terrain } from './data'
import { canPlace, gridOf, inHand, kingsOf, seatOf, spotProblem, QUEST_IDS, tallies, tally, tilesFor, withTile, type KdAction, type KdOptions, type KdState, type Quest, type Slot } from './rules'

const sorted = (ids: number[]): Slot[] => [...ids].sort((a, b) => a - b).map((id) => ({ id, seat: null }))

/** 抽两条不同的考题；近郊和四角再抽一种地形 */
const drawQuests = (rng: () => number): Quest[] => shuffle(rng, QUEST_IDS).slice(0, 2).map((id) => ({ id, terrain: id === 'near' || id === 'corners' ? randInt(rng, TERRAINS.length) as Terrain : null }))
/** 这一列走完了：选好的变成本轮，再翻一列新的；牌堆空了就只拼不选 */
function turnOver(s: KdState, events: GameEvent[]): KdState {
  if (!s.next.length) { events.push({ type: 'over' }); return { ...s, step: s.row.length, stage: 'over' } }
  const n = s.next.length, fresh = s.deck.slice(0, n)
  events.push({ type: 'flip', ids: [...fresh].sort((a, b) => a - b) })
  return { ...s, row: s.next, next: sorted(fresh), deck: s.deck.slice(n), deckLeft: s.deckLeft - fresh.length, round: s.round + (fresh.length ? 1 : 0), step: 0, stage: 'place' }
}
/** 一个国王行动完，轮到下一个 */
function advance(s: KdState, events: GameEvent[]): KdState {
  const count = s.row.length || s.opening.length
  return s.step + 1 < count ? { ...s, step: s.step + 1, stage: s.row.length ? 'place' : 'pick' } : turnOver(s, events)
}

export const engine: GameEngine<KdState, KdAction, KdOptions> = {
  defaultOptions: { middle: true, harmony: true, grand: false, quests: false },

  init(players, seed, options) {
    const rng = rngFrom(seed), count = players.length, kings = kingsOf(count), grand = count === 2 && !!options.grand
    const deck = shuffle(rng, DOMINOES.map((d) => d.id)).slice(0, tilesFor(count, grand))
    const opening = shuffle(rng, Array.from({ length: kings }, (_, i) => i % count))
    // 考题放在最后抽，开不开都是同一副牌序。居中和圆满自己就在题池里，开了考题不再单独算
    const quests = options.quests ? drawQuests(rng) : []
    return {
      ...(options.extVersion === 1 && (options.xTradeGate === 3 || options.xTradeGate === 5) ? { trade: options.xTradeGate } : {}),
      ...(options.extVersion === 1 && options.xRoyalPost === true ? { royal: true } : {}),
      size: grand ? 7 : 5, middle: !!options.middle && !quests.length, harmony: !!options.harmony && !quests.length, quests,
      deck: deck.slice(kings), deckLeft: deck.length - kings, rounds: deck.length / kings, round: 1,
      opening, row: [], next: sorted(deck.slice(0, kings)), step: 0, stage: 'pick',
      kingdoms: Array.from({ length: count }, () => ({ tiles: [], dropped: [] })),
    }
  },

  active: (s) => { const seat = seatOf(s); return seat === null ? [] : [seat] },

  validate(s, seat, action) {
    if (s.stage === 'over') return '对局已经结束'
    if (seat !== seatOf(s)) return '还没轮到你'
    if (!action || typeof action !== 'object') return '动作格式不正确'
    if (action.type === 'pick') {
      if (s.stage !== 'pick') return '先把手上的地块拼进王国，再选新的'
      const slot = isDomino(action.id) ? s.next.find((x) => x.id === action.id) : undefined
      if (!slot) return '这一列里没有这块地'
      if (action.post !== undefined && (typeof action.post !== 'boolean' || (action.post && !mayPost(s, seat, action.id)))) return '每人仅能指定一次当列编号最小的地块为驿站'
      return slot.seat === null ? null : '这块地已经有国王了，换一块'
    }
    if (action.type !== 'place' && action.type !== 'drop') return '没有这种操作'
    const id = inHand(s)
    if (id === null) return '现在该选地块，不用拼'
    const grid = gridOf(s.kingdoms[seat]!, s.size)
    if (action.type === 'drop') return canPlace(grid, id) ? '这块地还放得下，不能弃掉' : null
    const { row, col, turn } = action
    if (![row, col, turn].every(Number.isInteger) || turn < 0 || turn > 3) return '位置格式不正确'
    if (Math.max(Math.abs(row), Math.abs(col)) > s.size) return `王国最大 ${s.size}×${s.size}，放这里会超出边界`
    return spotProblem(grid, id, { row, col, turn })
  },

  reduce(s, seat, action) {
    const events: GameEvent[] = []
    if (action.type === 'pick') {
      const kingdoms = action.post ? s.kingdoms.map((k, i) => seat === i ? { ...k, post: action.id } : k) : s.kingdoms
      events.push({ type: 'pick', seat, id: action.id, step: s.step, ...(action.post ? { post: true } : {}) })
      return { state: advance({ ...s, kingdoms, next: s.next.map((slot) => (slot.id === action.id ? { ...slot, seat } : slot)) }, events), events }
    }
    const id = inHand(s)!, old = s.kingdoms[seat]!
    const now = action.type === 'place' ? withTile(old, id, action) : { ...old, dropped: [...old.dropped, id] }
    if (action.type === 'place') events.push({ type: 'place', seat, id, step: s.step, row: action.row, col: action.col, turn: action.turn, gain: tally(now, s).total - tally(old, s).total })
    else events.push({ type: 'drop', seat, id, step: s.step })
    const placed: KdState = { ...s, kingdoms: s.kingdoms.map((k, i) => (i === seat ? now : k)) }
    // 还有新的一列就接着选；最后一轮只拼不选
    return { state: s.next.length ? { ...placed, stage: 'pick' } : advance(placed, events), events }
  },

  result(s) {
    if (s.stage !== 'over') return null
    const all = tallies(s), key = (i: Seat) => [all[i]!.total, all[i]!.largest, all[i]!.crowns] as const
    const order = all.map((_, i) => i).sort((a, b) => key(b)[0] - key(a)[0] || key(b)[1] - key(a)[1] || key(b)[2] - key(a)[2])
    const best = key(order[0]!), winners = all.map((_, i) => i).filter((i) => key(i).every((v, k) => v === best[k]))
    const level = all.filter((t) => t.total === best[0])
    const reason = level.length === 1 ? `王国价值最高，${best[0]} 分`
      : winners.length > 1 ? `同为 ${best[0]} 分，最大领地和皇冠也一样多，并列获胜`
        : level.filter((t) => t.largest === best[1]).length === 1 ? `同为 ${best[0]} 分，最大的领地有 ${best[1]} 格，更胜一筹` : `同为 ${best[0]} 分，最大领地一样大，皇冠更多的获胜`
    return { winners, scores: all.map((t) => t.total), reason }
  },

  // 唯一的秘密是牌堆：只给剩余张数。事件里只有翻开的地块，不用再脱敏
  view: (s) => ({ ...s, deck: [] }),
  score: (s, seat) => tally(s.kingdoms[seat]!, s).total,
  ai: (view, seat, difficulty, rng) => chooseAction(view, seat, difficulty, rng),
}
