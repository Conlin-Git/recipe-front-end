/** 拼地形引擎：摸牌、放块、派米宝、闭合结算、终局清点。 */
import { rngFrom, shuffle } from '../core/rng'
import type { GameEngine, GameEvent, Seat } from '../core/types'
import { chooseAction } from './ai'
import { QUICK_TOTAL, START, TYPES } from './data'
import { infill, recallable, award, canPlace, claimable, claimProblem, closings, finals, spotProblem, totalOf, type CcAction, type CcOptions, type CcState } from './rules'

/** 给下一位摸牌：哪儿都放不下的弃掉重摸，牌堆空了就终局清点 */
function draw(s: CcState, events: GameEvent[]): CcState {
  const deck = [...s.deck], dropped = [...s.dropped]
  while (deck.length) {
    const t = deck.shift()!
    if (canPlace(s.tiles, t)) { events.push({ type: 'draw', seat: s.turn, t }); return { ...s, deck, left: deck.length, dropped, hand: t, stage: 'tile' } }
    dropped.push(t)
    events.push({ type: 'drop', seat: s.turn, t })
  }
  events.push({ type: 'over' })
  return { ...s, deck, left: 0, dropped, hand: null, stage: 'over', points: award(s.points, finals(s)) }
}
/** 米宝放完或决定不放之后：闭合的计分、收回米宝，再轮到下一位 */
function finish(s: CcState, events: GameEvent[]): CcState {
  const done = closings(s.tiles, s.men), back = new Set(done.flatMap((d) => d.men))
  for (const { group, points, winners, men } of done) events.push({ type: 'close', kind: group.kind, nodes: group.nodes.map(([i, k]) => [i, k]), points, winners, men: men.map((m) => ({ ...m })) })
  return draw({ ...s, points: award(s.points, done), men: s.men.filter((m) => !back.has(m)), turn: (s.turn + 1) % s.players }, events)
}

/** 没有派遣选择时也要结算一次补缺。 */
function skip(s: CcState, events: GameEvent[]) {
  const gain = infill(s)
  if (!gain) return finish(s, events)
  events.push({ type:'infill', seat:s.turn, points:gain })
  const points = s.points.map((p,i) => i === s.turn ? { ...p, fill:(p.fill ?? 0) + gain } : p)
  return finish({ ...s, points }, events)
}

export const engine: GameEngine<CcState, CcAction, CcOptions> = {
  defaultOptions: { noFarmers: false, quick: false },

  init(players, seed, options) {
    const rng = rngFrom(seed)
    const all = shuffle(rng, TYPES.flatMap((t, i) => Array<number>(i === START ? t.count - 1 : t.count).fill(i)))
    const deck = options.quick ? all.slice(0, QUICK_TOTAL - 1) : all
    return draw({
      ...(options.extVersion === 1 && (options.xInfill === 1 || options.xInfill === 2) ? { fill:options.xInfill } : {}),
      ...(options.extVersion === 1 && (options.xRecall === 1 || options.xRecall === 2) ? { recalls:players.map(() => options.xRecall!) } : {}),
      noFarmers: !!options.noFarmers, quick: !!options.quick, players: players.length,
      tiles: [{ t: START, x: 0, y: 0, r: 0, seat: null }], men: [],
      points: players.map(() => ({ city: 0, road: 0, cloister: 0, field: 0 })),
      deck, left: deck.length, dropped: [], hand: null, turn: Math.floor(rng() * players.length), stage: 'tile',
    }, [])
  },

  active: (s) => (s.stage === 'over' ? [] : [s.turn]),

  validate(s, seat, action) {
    if (s.stage === 'over') return '对局已经结束'
    if (seat !== s.turn) return '还没轮到你'
    if (!action || typeof action !== 'object') return '动作格式不正确'
    if (action.type === 'place') {
      if (s.stage !== 'tile') return '这块已经放好了，现在决定要不要派米宝'
      const { x, y, r } = action
      if (![x, y, r].every(Number.isInteger) || r < 0 || r > 3 || Math.abs(x) > 100 || Math.abs(y) > 100) return '位置格式不正确'
      return spotProblem(s.tiles, s.hand!, { x, y, r })
    }
    if (action.type === 'recall') return recallable(s, seat).some(m => m.tile === action.tile && m.feat === action.feat) ? null : '仅可召回自己尚未闭合的道路或城中的米宝'
    if (action.type !== 'claim' && action.type !== 'skip') return '没有这种操作'
    if (s.stage !== 'man') return '先把手上的地形块放下'
    if (action.type === 'skip') return null
    if (!Number.isInteger(action.feat) || action.feat < 0) return '位置格式不正确'
    return claimProblem(s, seat, action.feat)
  },

  reduce(s, seat, action) {
    const events: GameEvent[] = []
    if (action.type === 'place') {
      const { x, y, r } = action, t = s.hand!
      const next: CcState = { ...s, tiles: [...s.tiles, { t, x, y, r, seat }], hand: null, stage: 'man' }
      events.push({ type: 'place', seat, tile: s.tiles.length, t, x, y, r })
      // 没有能占的地方，或者手上没有米宝：不用再问，直接结算
      return { state: claimable(next, seat).length || recallable(next, seat).length ? next : skip(next, events), events }
    }
    if (action.type === 'skip') return { state: skip(s, events), events }
    if (action.type === 'recall') {
      const men = s.men.filter(m => m.tile !== action.tile || m.feat !== action.feat || m.seat !== seat)
      const recalls = s.recalls!.map((v,i) => i === seat ? v - 1 : v)
      events.push({type:'recall', seat, tile:action.tile, feat:action.feat})
      return { state:finish({ ...s, men, recalls }, events), events }
    }
    const man = { seat, tile: s.tiles.length - 1, feat: action.feat }
    events.push({ type: 'claim', ...man, kind: TYPES[s.tiles[man.tile]!.t]!.feats[man.feat]!.kind })
    return { state: finish({ ...s, men: [...s.men, man] }, events), events }
  },

  result(s) {
    if (s.stage !== 'over') return null
    const scores = s.points.map(totalOf), best = Math.max(...scores)
    const winners = scores.flatMap((n, i): Seat[] => (n === best ? [i] : []))
    return { winners, scores, reason: winners.length > 1 ? `同为 ${best} 分，并列获胜` : `${s.fill ? '含补缺奖' : '城、路、修道院和草地'}合计 ${best} 分，领先全场` }
  },

  // 唯一的秘密是牌堆的内容和顺序：只给剩余张数。事件里只有已经翻开的牌，不用再脱敏
  view: (s) => ({ ...s, deck: [] }),
  score: (s, seat) => totalOf(s.points[seat]!),
  ai: (view, seat, difficulty, rng) => chooseAction(view, seat, difficulty, rng),
}
