import { pick, randInt, rngFrom, rollDie, shuffle } from '../core/rng'
import type { GameEngine, GameEvent, Seat } from '../core/types'
import { chooseAction } from './ai'
import {
  ANY_PORT, BANK_EACH, CARD_COUNT, COAST, COST, GRID, HAND_LIMIT, KNIGHT, LAND_COUNT, LIMIT, MAX_OFFERS, MONOPOLY, NUMBERS, PLENTY, POINT, PORTS, ROADS, pips, type Build,
} from './data'

export type Phase = 'setup-town' | 'setup-road' | 'roll' | 'discard' | 'robber' | 'steal' | 'main' | 'roads' | 'trade' | 'over'
export interface Trade { give: number[]; want: number[]; /** null 表示还没回应 */ replies: Array<boolean | null>; until: number }
export interface CatanState {
  firstPort?: number
  portUsed?: boolean
  contracts?: number[]
  /** 19 块地形：资源编号，沙漠为 -1 */
  lands: number[]
  /** 数字圆片，沙漠为 0 */
  numbers: number[]
  ports: Array<{ edge: number; kind: number }>
  robber: number
  /** 72 条边与 54 个顶点的主人，-1 为空 */
  roads: number[]
  owner: number[]
  /** 0 空、1 村庄、2 城市 */
  level: number[]
  bank: number[]
  /** 别人的手牌在视图里为 null，只能看到 count */
  hands: Array<number[] | null>
  count: number[]
  /** 未使用的发展卡（按种类计数），别人的为 null；cards 为公开张数 */
  devs: Array<number[] | null>
  cards: number[]
  /** 本回合刚买的，下回合才能用；只有当前玩家自己可见 */
  fresh: number[] | null
  deck: number[]
  deckLeft: number
  knights: number[]
  roadLen: number[]
  longest: Seat | null
  army: Seat | null
  phase: Phase
  turn: Seat
  first: Seat
  /** 开局放置进度，0 到 2n-1，蛇形 */
  step: number
  lastTown: number
  turns: number
  dice: number[] | null
  owe: number[]
  played: boolean
  freeRoads: number
  offers: number
  trade: Trade | null
  /** 掷骰前打骑士时，抢完要回到掷骰 */
  rolled: boolean
  victims: Seat[]
  target: number
  winner: Seat | null
  limit: boolean
  /** 房规「友善强盗」。旧存档里没有这一项，当作没开 */
  friendly?: boolean
}
export type CatanAction =
  | { type: 'town'; at: number } | { type: 'road'; at: number; contract?: boolean } | { type: 'city'; at: number } | { type: 'card' }
  | { type: 'roll' } | { type: 'discard'; cards: number[] } | { type: 'robber'; at: number } | { type: 'steal'; from: Seat }
  | { type: 'knight' } | { type: 'roads' } | { type: 'plenty'; a: number; b: number } | { type: 'monopoly'; res: number }
  | { type: 'bank'; give: number; want: number }
  | { type: 'offer'; give: number[]; want: number[] } | { type: 'reply'; yes: boolean } | { type: 'deal'; with: Seat } | { type: 'cancel' }
  | { type: 'stop' } | { type: 'end' }
export interface CatanOptions { extVersion?: 1; xVisitingPort?: boolean; xContractRoad?: 0 | 1 | 2; target: number; /** 友善强盗 */ friendly: boolean }

/** 兜底：到第 200 轮仍无人达标时按分数结算 */
export const MAX_ROUNDS = 200
const REPLY_MS = 30_000
export const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)
const zero = () => [0, 0, 0, 0, 0]
export const covers = (hand: readonly number[], cost: readonly number[]) => cost.every((n, i) => hand[i]! >= n)

export const engine: GameEngine<CatanState, CatanAction, CatanOptions> = {
  defaultOptions: { target: 10, friendly: false },
  init(players, seed, options) {
    const rng = rngFrom(seed), n = players.length
    const { lands, numbers } = island(rng)
    // 9 个港口沿 30 条海岸边均匀分布，间隔 3、3、4 循环
    const shift = randInt(rng, 10)
    const kinds = shuffle(rng, PORTS)
    const ports = kinds.map((kind, i) => ({ edge: COAST[(shift + i * 3 + Math.floor(i / 3)) % 30]!, kind }))
    const first = randInt(rng, n)
    const contracts = options.extVersion === 1 && (options.xContractRoad === 1 || options.xContractRoad === 2) ? options.xContractRoad : 0
    const deck = shuffle(rng, CARD_COUNT.flatMap((c, kind) => Array<number>(c).fill(kind)))
    const target = [8, 10, 12].includes(Number(options.target)) ? Number(options.target) : 10
    return {
      ...(options.extVersion === 1 && options.xVisitingPort === true ? { firstPort: randInt(rngFrom(seed), ports.filter(p => p.kind === ANY_PORT).length), portUsed: false } : {}),
      ...(contracts ? { contracts: players.map(() => contracts) } : {}),
      lands, numbers, ports, robber: lands.indexOf(-1),
      roads: Array<number>(GRID.edges.length).fill(-1), owner: Array<number>(GRID.vertices.length).fill(-1), level: Array<number>(GRID.vertices.length).fill(0),
      bank: Array<number>(5).fill(BANK_EACH), hands: players.map(zero), count: players.map(() => 0), devs: players.map(zero), cards: players.map(() => 0), fresh: zero(),
      deck, deckLeft: deck.length, knights: players.map(() => 0), roadLen: players.map(() => 0), longest: null, army: null,
      phase: 'setup-town', turn: first, first, step: 0, lastTown: -1, turns: 0, dice: null, owe: players.map(() => 0), played: false, freeRoads: 0, offers: 0,
      trade: null, rolled: false, victims: [], target, winner: null, limit: false, friendly: options.friendly === true,
    }
  },
  active(s) {
    if (s.phase === 'over') return []
    if (s.phase === 'discard') return s.owe.flatMap((n, i) => (n ? [i] : []))
    if (s.phase === 'trade') { const wait = waiting(s); return wait.length ? wait : [s.turn] }
    return [s.turn]
  },
  validate,
  reduce(state, seat, action, ctx) {
    const s = draft(state)
    const events: GameEvent[] = []
    apply(s, seat, action, rngFrom(ctx.rand), ctx.now, events)
    return { state: s, events }
  },
  result(s) {
    if (s.phase !== 'over') return null
    const scores = s.hands.map((_, i) => points(s, i))
    if (s.winner !== null) return { winners: [s.winner], scores, reason: `第 ${Math.max(1, Math.ceil(s.turns / s.hands.length))} 轮率先达到 ${s.target} 分` }
    const best = Math.max(...scores)
    return { winners: scores.flatMap((x, i) => (x === best ? [i] : [])), scores, reason: `打满 ${MAX_ROUNDS} 轮，按分数结算` }
  },
  ai: (view, seat, difficulty, rng) => chooseAction(view, seat, difficulty, rng),
  view(s, seat) {
    // 结束后摊牌
    if (s.phase === 'over') return { ...s, deck: [] }
    return { ...s, deck: [], hands: s.hands.map((h, i) => (i === seat ? h : null)), devs: s.devs.map((d, i) => (i === seat ? d : null)), fresh: s.turn === seat ? s.fresh : null }
  },
  viewEvents: (events, seat) => events.map((e) => {
    if (e.type === 'steal' && seat !== e.from && seat !== e.to) return { ...e, res: null }
    if (e.type === 'card' && seat !== e.seat) return { ...e, kind: null }
    if (e.type === 'discard' && seat !== e.seat) return { ...e, cards: null }
    return e
  }),
  score: points,
  deadline(s) {
    const wait = s.phase === 'trade' ? waiting(s) : []
    return wait.length ? { at: s.trade!.until, seat: wait[0]!, action: { type: 'reply', yes: false } } : null
  },
}

/** 随机岛屿：6 与 8 不相邻 */
function island(rng: () => number): { lands: number[]; numbers: number[] } {
  const lands = shuffle(rng, [-1, ...LAND_COUNT.flatMap((n, i) => Array<number>(n).fill(i))])
  let numbers: number[] = []
  for (let tries = 0; tries < 2000; tries++) {
    const pool = shuffle(rng, NUMBERS)
    let k = 0
    numbers = lands.map((l) => (l === -1 ? 0 : pool[k++]!))
    if (numbers.every((n, i) => pips(n) < 5 || GRID.adjacent[i]!.every((j) => pips(numbers[j]!) < 5))) break
  }
  return { lands, numbers }
}
function draft(s: CatanState): CatanState {
  return {
    ...s, roads: [...s.roads], owner: [...s.owner], level: [...s.level], bank: [...s.bank], hands: s.hands.map((h) => h && [...h]), count: [...s.count],
    devs: s.devs.map((d) => d && [...d]), cards: [...s.cards], fresh: s.fresh && [...s.fresh], deck: [...s.deck], knights: [...s.knights], roadLen: [...s.roadLen], owe: [...s.owe],
    trade: s.trade && { ...s.trade, replies: [...s.trade.replies] }, victims: [...s.victims],
  }
}
/** 还没回应报价的座位 */
export const waiting = (s: CatanState): Seat[] => (s.trade ? s.trade.replies.flatMap((r, i) => (r === null && i !== s.turn ? [i] : [])) : [])

// ================= 规则查询 =================

export function points(s: CatanState, seat: Seat): number {
  let n = s.devs[seat]?.[POINT] ?? 0
  s.owner.forEach((o, v) => { if (o === seat) n += s.level[v]! })
  return n + (s.longest === seat ? 2 : 0) + (s.army === seat ? 2 : 0)
}
/** 桌上人人都看得到的分，不含胜利点卡 */
export function openPoints(s: CatanState, seat: Seat): number {
  return points(s, seat) - (s.devs[seat]?.[POINT] ?? 0)
}
/** 友善强盗：公开只有 2 分的人，房子旁边不能放强盗，也不能抢他 */
const spared = (s: CatanState, seat: Seat) => !!s.friendly && openPoints(s, seat) <= 2
/** 强盗能放的地块，规则、界面和 AI 都问这里。友善强盗下哪儿都放不了时只剩沙漠，已经在沙漠就留在原地 */
export function robberSpots(s: CatanState): number[] {
  const spots = s.lands.flatMap((_, h) => (h !== s.robber && GRID.hexVertices[h]!.every((v) => s.owner[v] === -1 || !spared(s, s.owner[v]!)) ? [h] : []))
  return spots.length ? spots : [s.lands.indexOf(-1)]
}
export const built = (s: CatanState, seat: Seat, kind: 'road' | 'town' | 'city') =>
  kind === 'road' ? s.roads.filter((o) => o === seat).length : s.owner.filter((o, v) => o === seat && s.level[v] === (kind === 'town' ? 1 : 2)).length

/** 距离规则：相邻顶点都不能有房子 */
export const roomy = (s: CatanState, v: number) => s.level[v] === 0 && GRID.vertices[v]!.vertices.every((n) => s.level[n] === 0)
export function townReason(s: CatanState, seat: Seat, v: number): string | null {
  if (s.level[v]) return '这里已经有房子了'
  if (!roomy(s, v)) return '离别的房子太近，中间至少隔两条边'
  if (s.phase === 'setup-town') return null
  return GRID.vertices[v]!.edges.some((e) => s.roads[e] === seat) ? null : '要建在自己的路旁边'
}
export function roadReason(s: CatanState, seat: Seat, e: number): string | null {
  if (s.roads[e] !== -1) return '这里已经有路了'
  const edge = GRID.edges[e]!
  if (s.phase === 'setup-road') return edge.a === s.lastTown || edge.b === s.lastTown ? null : '这条路要连着刚放下的村庄'
  const joins = [edge.a, edge.b].some((v) => (s.level[v] ? s.owner[v] === seat : GRID.vertices[v]!.edges.some((x) => s.roads[x] === seat)))
  return joins ? null : '要接着自己的路或房子，并且不能穿过别人的房子'
}
export function buildSpots(s: CatanState, seat: Seat, kind: 'road' | 'town' | 'city'): number[] {
  if (kind === 'road') return s.roads.flatMap((_, e) => (roadReason(s, seat, e) ? [] : [e]))
  if (kind === 'town') return s.owner.flatMap((_, v) => (townReason(s, seat, v) ? [] : [v]))
  return s.owner.flatMap((o, v) => (o === seat && s.level[v] === 1 ? [v] : []))
}
/** 用银行换某种资源需要几张：4、3 或 2 */
export function visitingPort(s: CatanState, ahead = 0) {
  if (s.firstPort === undefined || !s.turns) return -1
  const all = s.ports.flatMap((p, i) => p.kind === ANY_PORT ? [i] : [])
  return all[(s.firstPort + Math.floor((s.turns - 1) / s.hands.length) + ahead) % all.length] ?? -1
}
export function rate(s: CatanState, seat: Seat, res: number): number {
  const normal = portRate(s, seat, res)
  if (normal === 2 || s.turn !== seat || s.portUsed !== false) return normal
  const port = s.ports[visitingPort(s)]
  if (!port) return normal
  const edge = GRID.edges[port.edge]!
  return s.owner[edge.a] === seat || s.owner[edge.b] === seat ? 2 : normal
}
function portRate(s: CatanState, seat: Seat, res: number): number {
  let best = 4
  for (const p of s.ports) {
    const e = GRID.edges[p.edge]!
    if (s.owner[e.a] !== seat && s.owner[e.b] !== seat) continue
    if (p.kind === res) return 2
    if (p.kind === ANY_PORT) best = 3
  }
  return best
}
/** 最长连续道路：同一条路只算一次，可以绕圈；遇到别人的房子就断开 */
export function longestRoad(roads: readonly number[], owner: readonly number[], seat: Seat): number {
  const used = new Set<number>()
  const walk = (v: number): number => {
    if (owner[v] !== -1 && owner[v] !== seat && used.size) return 0
    let best = 0
    for (const e of GRID.vertices[v]!.edges) {
      if (roads[e] !== seat || used.has(e)) continue
      used.add(e)
      const edge = GRID.edges[e]!
      best = Math.max(best, 1 + walk(edge.a === v ? edge.b : edge.a))
      used.delete(e)
    }
    return best
  }
  let best = 0
  const ends = new Set(roads.flatMap((o, e) => (o === seat ? [GRID.edges[e]!.a, GRID.edges[e]!.b] : [])))
  for (const v of ends) best = Math.max(best, walk(v))
  return best
}
const isCards = (list: unknown): list is number[] => Array.isArray(list) && list.length === 5 && list.every((n) => Number.isInteger(n) && n >= 0 && n <= 19)
const isRes = (r: unknown): r is number => Number.isInteger(r) && (r as number) >= 0 && (r as number) < 5
const within = (n: unknown, size: number): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < size

export const CONTRACT_COST = [0, 1, 2, 0, 0]
export function buildReason(s: CatanState, seat: Seat, kind: Build, contract = false): string | null {
  if (contract && (kind !== 'road' || s.phase !== 'main' || !s.contracts?.[seat])) return '只有主阶段付费建路且有雇工次数时可用'
  if (!covers(s.hands[seat]!, contract ? CONTRACT_COST : COST[kind])) return '资源不够'
  if (kind === 'card') return s.deckLeft ? null : '发展卡已经卖完了'
  if (built(s, seat, kind) >= LIMIT[kind]) return '这种棋子用完了'
  return buildSpots(s, seat, kind).length ? null : '现在没有能建的位置'
}
export function playReason(s: CatanState, seat: Seat, kind: number): string | null {
  if (kind === POINT) return '胜利点不用打出，自动计分'
  if (s.played) return '每回合只能用一张发展卡'
  const have = s.devs[seat]![kind]!
  if (!have) return '你没有这张卡'
  if (have - (s.fresh?.[kind] ?? 0) <= 0) return '这回合刚买的，下回合才能用'
  if (s.phase === 'roll') return kind === KNIGHT ? null : '先掷骰再用'
  if (s.phase !== 'main') return '现在不能用发展卡'
  if (kind === ROADS && (built(s, seat, 'road') >= LIMIT.road || !buildSpots(s, seat, 'road').length)) return '没有能铺路的位置'
  return null
}

function validate(s: CatanState, seat: Seat, action: CatanAction): string | null {
  if (s.phase === 'over') return '对局已经结束'
  if (!action || typeof action !== 'object') return '动作格式不对'
  if (action.type === 'discard') {
    if (s.phase !== 'discard' || !s.owe[seat]) return '你不用弃牌'
    if (!isCards(action.cards) || sum(action.cards) !== s.owe[seat]) return `要正好弃 ${s.owe[seat]} 张`
    return covers(s.hands[seat]!, action.cards) ? null : '你没有这么多牌'
  }
  if (action.type === 'reply') {
    if (s.phase !== 'trade' || seat === s.turn || s.trade!.replies[seat] !== null) return '现在没有需要你回应的报价'
    if (typeof action.yes !== 'boolean') return '动作格式不对'
    return !action.yes || covers(s.hands[seat]!, s.trade!.want) ? null : '你的资源不够'
  }
  if (seat !== s.turn) return '还没轮到你'
  const hand = s.hands[seat]!
  switch (action.type) {
    case 'town': {
      if (!within(action.at, s.owner.length)) return '位置不对'
      if (s.phase === 'setup-town') return townReason(s, seat, action.at)
      return s.phase !== 'main' ? '现在不能建造' : buildReason(s, seat, 'town') ?? townReason(s, seat, action.at)
    }
    case 'road': {
      if (!within(action.at, s.roads.length)) return '位置不对'
      if (action.contract !== undefined && typeof action.contract !== 'boolean') return '请选择是否使用雇工'
      if (action.contract) return buildReason(s, seat, 'road', true) ?? roadReason(s, seat, action.at)
      if (s.phase === 'setup-road' || s.phase === 'roads') return roadReason(s, seat, action.at)
      return s.phase !== 'main' ? '现在不能建造' : buildReason(s, seat, 'road') ?? roadReason(s, seat, action.at)
    }
    case 'city':
      if (s.phase !== 'main') return '现在不能建造'
      if (!within(action.at, s.owner.length) || s.owner[action.at] !== seat || s.level[action.at] !== 1) return '只能在自己的村庄上升级'
      return buildReason(s, seat, 'city')
    case 'card': return s.phase !== 'main' ? '现在不能买卡' : buildReason(s, seat, 'card')
    case 'roll': return s.phase === 'roll' ? null : '现在不能掷骰'
    case 'robber': {
      if (s.phase !== 'robber') return '现在不能移动强盗'
      if (!within(action.at, 19)) return '位置不对'
      const spots = robberSpots(s)
      if (spots.includes(action.at)) return null
      if (action.at === s.robber) return '强盗必须换一块地'
      return spots.length === 1 && s.lands[spots[0]!] === -1 ? '别的地块都挨着只有 2 分的人，强盗只能放在沙漠' : '友善强盗：不能放到只有 2 分的人的房子旁边'
    }
    case 'steal': return s.phase !== 'steal' ? '现在不能抢牌' : s.victims.includes(action.from) ? null : '不能抢这位玩家'
    case 'knight': return playReason(s, seat, KNIGHT)
    case 'roads': return playReason(s, seat, ROADS)
    case 'plenty': {
      if (!isRes(action.a) || !isRes(action.b)) return '选两张资源'
      const want = zero(); want[action.a]!++; want[action.b]!++
      return playReason(s, seat, PLENTY) ?? (covers(s.bank, want) ? null : '银行里没有这么多')
    }
    case 'monopoly': return isRes(action.res) ? playReason(s, seat, MONOPOLY) : '选一种资源'
    case 'bank': {
      if (s.phase !== 'main') return '现在不能交易'
      if (!isRes(action.give) || !isRes(action.want) || action.give === action.want) return '选两种不同的资源'
      const n = rate(s, seat, action.give)
      return hand[action.give]! < n ? `要 ${n} 张才能换 1 张` : s.bank[action.want] ? null : '银行里没有这种资源了'
    }
    case 'offer':
      if (s.phase !== 'main') return '现在不能交易'
      if (s.offers >= MAX_OFFERS) return `每回合最多报价 ${MAX_OFFERS} 次`
      if (!isCards(action.give) || !isCards(action.want) || !sum(action.give) || !sum(action.want)) return '双方都要拿出资源'
      if (action.give.some((n, i) => n && action.want[i])) return '不能用同一种资源换同一种资源'
      return covers(hand, action.give) ? null : '你的资源不够'
    case 'deal': return s.phase !== 'trade' ? '现在没有报价' : within(action.with, s.hands.length) && s.trade!.replies[action.with] === true ? null : '对方没有接受'
    case 'cancel': return s.phase === 'trade' ? null : '现在没有报价'
    case 'stop': return s.phase === 'roads' ? null : '现在不能停'
    case 'end': return s.phase === 'main' ? null : s.phase === 'roll' ? '先掷骰' : '先完成当前操作'
    default: return '不认识的动作'
  }
}

// ================= 执行 =================

/** 手牌变动；别人的手牌在 AI 视图里是 null，只更新张数 */
function give(s: CatanState, seat: Seat, res: number, n: number) {
  const hand = s.hands[seat]
  if (hand) hand[res]! += n
  s.count[seat]! += n
}
function pay(s: CatanState, seat: Seat, cost: readonly number[]) {
  cost.forEach((n, r) => { if (n) { give(s, seat, r, -n); s.bank[r]! += n } })
}
export function apply(s: CatanState, seat: Seat, action: CatanAction, rng: () => number, now: number, events: GameEvent[]) {
  const n = s.hands.length
  switch (action.type) {
    case 'town': {
      const setup = s.phase === 'setup-town'
      if (!setup) pay(s, seat, COST.town)
      s.owner[action.at] = seat
      s.level[action.at] = 1
      events.push({ type: 'town', seat, at: action.at })
      if (setup) {
        s.lastTown = action.at
        s.phase = 'setup-road'
        // 第二个村庄立即产出一次
        if (s.step >= n) {
          const gains = GRID.vertices[action.at]!.hexes.flatMap((h) => (s.lands[h]! >= 0 ? [{ seat, res: s.lands[h]!, n: 1, hex: h }] : []))
          for (const g of gains) { give(s, seat, g.res, 1); s.bank[g.res]!-- }
          events.push({ type: 'produce', gains })
        }
      } else roads(s, events)
      break
    }
    case 'city':
      pay(s, seat, COST.city)
      s.level[action.at] = 2
      events.push({ type: 'city', seat, at: action.at })
      break
    case 'road': {
      if (s.phase === 'main') {
        pay(s, seat, action.contract ? CONTRACT_COST : COST.road)
        if (action.contract) s.contracts = s.contracts!.map((left, i) => i === seat ? left - 1 : left)
      }
      s.roads[action.at] = seat
      events.push({ type: 'road', seat, at: action.at, ...(action.contract ? { contract: true } : {}) })
      roads(s, events)
      if (s.phase === 'setup-road') {
        s.step++
        s.lastTown = -1
        if (s.step === 2 * n) { s.phase = 'roll'; s.turn = s.first; s.turns = 1 }
        else { s.phase = 'setup-town'; s.turn = (s.first + (s.step < n ? s.step : 2 * n - 1 - s.step)) % n }
      } else if (s.phase === 'roads' && (--s.freeRoads <= 0 || !buildSpots(s, seat, 'road').length)) { s.phase = 'main'; s.freeRoads = 0 }
      break
    }
    case 'card': {
      pay(s, seat, COST.card)
      const kind = s.deck.pop() ?? null
      s.deckLeft--
      s.cards[seat]!++
      if (kind !== null) { s.devs[seat]![kind]!++; if (s.fresh) s.fresh[kind]!++ }
      events.push({ type: 'card', seat, kind })
      break
    }
    case 'roll': {
      const a = rollDie(rng), b = rollDie(rng)
      s.dice = [a, b]
      s.rolled = true
      events.push({ type: 'roll', seat, dice: [a, b] })
      if (a + b === 7) {
        s.owe = s.count.map((c) => (c > HAND_LIMIT ? Math.floor(c / 2) : 0))
        s.phase = s.owe.some(Boolean) ? 'discard' : 'robber'
        events.push({ type: 'seven', owe: s.owe })
      } else { produce(s, a + b, events); s.phase = 'main' }
      break
    }
    case 'discard':
      pay(s, seat, action.cards)
      s.owe[seat] = 0
      events.push({ type: 'discard', seat, n: sum(action.cards), cards: action.cards })
      if (!s.owe.some(Boolean)) s.phase = 'robber'
      break
    case 'robber': {
      const from = s.robber
      s.robber = action.at
      s.victims = [...new Set(GRID.hexVertices[action.at]!.map((v) => s.owner[v]!).filter((o) => o !== -1 && o !== seat && s.count[o] && !spared(s, o)))]
      events.push({ type: 'robber', seat, from, to: action.at })
      if (s.victims.length > 1) s.phase = 'steal'
      else { if (s.victims.length) steal(s, seat, s.victims[0]!, rng, events); s.victims = []; s.phase = s.rolled ? 'main' : 'roll' }
      break
    }
    case 'steal':
      steal(s, seat, action.from, rng, events)
      s.victims = []
      s.phase = s.rolled ? 'main' : 'roll'
      break
    case 'knight': {
      use(s, seat, KNIGHT, events)
      s.knights[seat]!++
      const lead = s.army === null ? 2 : s.knights[s.army]!
      if (s.army !== seat && s.knights[seat]! > lead) { events.push({ type: 'army', seat, from: s.army }); s.army = seat }
      s.phase = 'robber'
      break
    }
    case 'roads':
      use(s, seat, ROADS, events)
      s.freeRoads = Math.min(2, LIMIT.road - built(s, seat, 'road'))
      s.phase = 'roads'
      break
    case 'plenty':
      use(s, seat, PLENTY, events)
      for (const r of [action.a, action.b]) { give(s, seat, r, 1); s.bank[r]!-- }
      events.push({ type: 'gift', seat, res: [action.a, action.b] })
      break
    case 'monopoly': {
      use(s, seat, MONOPOLY, events)
      const taken = s.hands.map((h, i) => (i === seat || !h ? 0 : h[action.res]!))
      taken.forEach((k, i) => { if (k) { give(s, i, action.res, -k); give(s, seat, action.res, k) } })
      events.push({ type: 'monopoly', seat, res: action.res, taken })
      break
    }
    case 'bank': {
      const k = rate(s, seat, action.give)
      const visiting = k < portRate(s, seat, action.give)
      if (visiting) s.portUsed = true
      give(s, seat, action.give, -k); s.bank[action.give]! += k
      give(s, seat, action.want, 1); s.bank[action.want]!--
      events.push({ type: 'bank', seat, give: action.give, n: k, want: action.want, ...(visiting ? { visiting } : {}) })
      break
    }
    case 'offer':
      s.offers++
      // 手里一张牌都没有的人不可能接受，直接算拒绝，不用等
      s.trade = { give: action.give, want: action.want, replies: s.hands.map((_, i) => (i === seat || s.count[i]! < sum(action.want) ? false : null)), until: now + REPLY_MS }
      s.phase = 'trade'
      events.push({ type: 'offer', seat, give: action.give, want: action.want })
      collapse(s, events)
      break
    case 'reply':
      s.trade!.replies[seat] = action.yes
      events.push({ type: 'reply', seat, yes: action.yes })
      collapse(s, events)
      break
    case 'deal': {
      const t = s.trade!
      for (let r = 0; r < 5; r++) {
        give(s, seat, r, t.want[r]! - t.give[r]!)
        give(s, action.with, r, t.give[r]! - t.want[r]!)
      }
      events.push({ type: 'deal', seat, with: action.with, give: t.give, want: t.want })
      s.trade = null
      s.phase = 'main'
      break
    }
    case 'cancel': s.trade = null; s.phase = 'main'; events.push({ type: 'cancel', seat }); break
    case 'stop': s.freeRoads = 0; s.phase = 'main'; break
    case 'end': nextTurn(s); events.push({ type: 'turn', seat: s.turn }); break
  }
  // 只有轮到自己时才能获胜；开局放置阶段不判定
  if (s.phase !== 'over' && !s.phase.startsWith('setup') && points(s, s.turn) >= s.target) {
    s.winner = s.turn
    s.phase = 'over'
    s.trade = null
    events.push({ type: 'win', seat: s.turn })
  }
}
/** 所有人都拒绝时报价自动作废 */
function collapse(s: CatanState, events: GameEvent[]) {
  if (!waiting(s).length && !s.trade!.replies.includes(true)) { s.trade = null; s.phase = 'main'; events.push({ type: 'nodeal', seat: s.turn }) }
}
function use(s: CatanState, seat: Seat, kind: number, events: GameEvent[]) {
  s.devs[seat]![kind]!--
  s.cards[seat]!--
  s.played = true
  events.push({ type: 'play', seat, kind })
}
function steal(s: CatanState, seat: Seat, from: Seat, rng: () => number, events: GameEvent[]) {
  const hand = s.hands[from]
  if (!hand) { s.count[from]!--; s.count[seat]!++; return }
  const res = pick(rng, hand.flatMap((n, r) => Array<number>(n).fill(r)))
  give(s, from, res, -1)
  give(s, seat, res, 1)
  events.push({ type: 'steal', from, to: seat, res })
}
/** 某种资源银行不够付给所有人时，谁都拿不到；只涉及一位玩家时他拿走剩下的 */
export function produce(s: CatanState, roll: number, events: GameEvent[]) {
  const gains: Array<{ seat: Seat; res: number; n: number; hex: number }> = []
  s.numbers.forEach((num, h) => {
    if (num !== roll || h === s.robber) return
    for (const v of GRID.hexVertices[h]!) if (s.level[v]) gains.push({ seat: s.owner[v]!, res: s.lands[h]!, n: s.level[v]!, hex: h })
  })
  const short: number[] = []
  for (let r = 0; r < 5; r++) {
    const list = gains.filter((g) => g.res === r)
    if (sum(list.map((g) => g.n)) <= s.bank[r]!) continue
    short.push(r)
    let left = new Set(list.map((g) => g.seat)).size === 1 ? s.bank[r]! : 0
    for (const g of list) { g.n = Math.min(g.n, left); left -= g.n }
  }
  const paid = gains.filter((g) => g.n)
  for (const g of paid) { give(s, g.seat, g.res, g.n); s.bank[g.res]! -= g.n }
  events.push({ type: 'produce', roll, hexes: s.numbers.flatMap((num, h) => (num === roll && h !== s.robber ? [h] : [])), gains: paid, short })
}
/** 重算道路长度与最长道路归属：并列时保持原主；原主被截断后若多人并列则收回 */
function roads(s: CatanState, events: GameEvent[]) {
  s.roadLen = s.hands.map((_, i) => longestRoad(s.roads, s.owner, i))
  const best = Math.max(...s.roadLen), old = s.longest
  if (old !== null && s.roadLen[old] === best && best >= 5) return
  const top = s.roadLen.flatMap((n, i) => (n === best ? [i] : []))
  s.longest = best >= 5 && top.length === 1 ? top[0]! : null
  if (s.longest !== old) events.push({ type: 'longest', seat: s.longest, from: old })
}
function nextTurn(s: CatanState) {
  const n = s.hands.length
  if (s.turns >= MAX_ROUNDS * n) { s.phase = 'over'; s.limit = true; return }
  s.turns++
  if (s.portUsed !== undefined) s.portUsed = false
  s.turn = (s.turn + 1) % n
  s.phase = 'roll'
  s.dice = null
  s.rolled = false
  s.played = false
  s.offers = 0
  s.fresh = zero()
}
