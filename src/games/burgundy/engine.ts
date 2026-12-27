import { randInt, rngFrom, rollDie, shuffle } from '../core/rng'
import type { GameEngine, GameEvent, Seat } from '../core/types'
import { chooseAction } from './ai'
import {
  ADJ_BUILDING, ADJ_CROWN, ADJ_RIVER, ADJ_TAKE, AREA, BANK, BLACK_COUNT, BUY_ANY, CARPENTER, CENTER, CHURCH, CITY_HALL, DEPOT_SLOTS, END_ANIMALS, END_BONUS,
  END_BUILDING, END_SOLD, END_SOLD_TYPES, FIRST, GRID, HERD_PLUS, INN, KINDS, LANDS, MARKET, MINE_WORKER, PHASE_BONUS, SELL_SILVER, SELL_WORKER, SHIP_TWO, TILES,
  TOWER, TWIN, WAREHOUSE, WORKER_TWO, WORK_FOUR, WORK_SILVER, isTile, type Kind,
} from './data'

export interface Player {
  land: number
  /** 37 格上的板块编号，-1 为空 */
  cells: number[]
  store: number[]
  /** 六种货物各有几块，最多同时存 3 种 */
  goods: number[]
  sold: number[]
  silver: number
  workers: number
  salvage?: number
  vp: number
  /** 对局中的得分分项：铺设板块、填满区域与颜色、卖货。更新前开始的对局没有这一项 */
  tally?: number[]
  /** 已放下的修道院能力 */
  know: number[]
  bonus: Array<{ kind: Kind; big: boolean }>
  dice: number[]
  used: boolean[]
  bought: boolean
  /** 航线位置；同一位置后到的在上面，先行动 */
  pos: number
  stamp: number
}
export type Pending = { type: 'castle' } | { type: 'take'; kinds: Kind[] } | { type: 'sell' } | { type: 'place' } | { type: 'ship' }
export interface FinalScore { goods: number; silver: number; workers: number; cloister: number }
export interface BurgundyState {
  players: Player[]
  phase: number
  round: number
  step: 'roll' | 'act' | 'over'
  order: Seat[]
  turn: number
  white: number
  duty?: boolean
  salvageLimit?: number
  depots: Array<{ tiles: number[]; goods: number[] }>
  black: number[]
  /** 每阶段 5 块货物；未来阶段对所有人保密 */
  piles: number[][]
  decks: Record<Kind, number[]>
  blackDeck: number[]
  /** 连锁效果，后进先出 */
  pending: Pending[]
  /** 每种颜色依次填满的座位 */
  finished: Record<Kind, Seat[]>
  final: FinalScore[] | null
}
/** die 为 0 / 1 表示用哪颗骰子；为 -1 表示执行连锁效果（城堡、建筑），不消耗骰子 */
export type BurgundyAction =
  | { type: 'roll' }
  | { type: 'salvage'; slot: number }
  | { type: 'take'; die: number; tile: number; drop: number | null }
  | { type: 'place'; die: number; slot: number; at: number }
  | { type: 'sell'; die: number; good: number }
  | { type: 'workers'; die: number }
  | { type: 'ship'; depot: number }
  | { type: 'buy'; tile: number; drop: number | null }
  | { type: 'skip' }
  | { type: 'end' }
export interface BurgundyOptions { land: 'same' | 'each'; extVersion?: number; xSalvage?: number; xDutyDepot?: boolean }
export type Purpose = 'take' | 'sell' | Kind

export const seatOf = (s: BurgundyState): Seat => s.order[s.turn]!
export const roundNo = (s: BurgundyState) => s.phase * 5 + s.round
export const sellRate = (s: BurgundyState) => s.players.length
export const has = (p: Player, know: number) => p.know.includes(know)
export const freeSlot = (p: Player) => p.store.indexOf(-1)

/** 把点数 from 调到 to 需要几个工人；1 与 6 相连，部分修道院提供免费 ±1 或让每个工人调 2 点。 */
export function adjustCost(p: Player, from: number, to: number, purpose: Purpose): number {
  const gap = Math.abs(from - to), steps = Math.min(gap, 6 - gap)
  const free = purpose === 'take' ? ADJ_TAKE : purpose === 'building' ? ADJ_BUILDING : purpose === 'ship' || purpose === 'pasture' ? ADJ_RIVER : purpose === 'sell' ? -1 : ADJ_CROWN
  return Math.ceil(Math.max(0, steps - (has(p, free) ? 1 : 0)) / (has(p, WORKER_TWO) ? 2 : 1))
}
/** 不看骰点，只看颜色、相邻与城区重复 */
export function fitReason(p: Player, tile: number, at: number): string | null {
  const land = LANDS[p.land]!, t = TILES[tile]!
  if (p.cells[at] !== -1) return '这一格已经有板块了'
  if (land.kinds[at] !== t.kind) return '颜色不对，要放在同色的格子里'
  if (!GRID.adjacent[at]!.some((n) => p.cells[n] !== -1)) return '必须挨着已经放好的板块'
  if (t.kind === 'building' && !has(p, TWIN) && land.regions[land.regionOf[at]!]!.some((c) => p.cells[c] !== -1 && TILES[p.cells[c]!]!.sub === t.sub)) return '这片城区里已经有同样的建筑'
  return null
}
export const depotOf = (s: BurgundyState, tile: number) => s.depots.findIndex((d) => d.tiles.includes(tile))
/** 船能装走多少：已有的种类必定装得下，新种类最多补到 3 种，数量多的优先 */
export function shipLoad(s: BurgundyState, p: Player, depot: number): number[] {
  const pool = Array<number>(6).fill(0)
  for (const d of has(p, SHIP_TWO) ? [depot, (depot + 1) % 6] : [depot]) for (const g of s.depots[d]!.goods) pool[g]!++
  let room = 3 - p.goods.filter(Boolean).length
  const fresh = pool.map((n, g) => ({ n, g })).filter(({ n, g }) => n && !p.goods[g]).sort((a, b) => b.n - a.n || a.g - b.g)
  for (const { g } of fresh) if (room-- <= 0) pool[g] = 0
  return pool
}
export const canBuyFrom = (s: BurgundyState, p: Player) => [...s.black, ...(has(p, BUY_ANY) ? s.depots.flatMap((d) => d.tiles) : [])].filter((t) => t !== -1)

export const engine: GameEngine<BurgundyState, BurgundyAction, BurgundyOptions> = {
  defaultOptions: { land: 'same' },
  init(players, seed, options) {
    const rng = rngFrom(seed), n = players.length
    const size: Record<Kind, number> = { building: 56, pasture: 28, ship: 26, castle: 16, mine: 12, cloister: 26 }
    const decks = {} as Record<Kind, number[]>
    const black: number[] = []
    for (const kind of KINDS) {
      let ids = Array.from({ length: size[kind] }, (_, i) => FIRST[kind] + i)
      if (kind === 'building' || kind === 'pasture') {
        // 每组 7 块里固定后 2 块进黑市
        black.push(...ids.filter((id) => (id - FIRST[kind]) % 7 >= 5))
        ids = shuffle(rng, ids.filter((id) => (id - FIRST[kind]) % 7 < 5))
      } else {
        ids = shuffle(rng, ids)
        black.push(...ids.splice(0, BLACK_COUNT[kind]))
      }
      decks[kind] = ids
    }
    const goods = shuffle(rng, Array.from({ length: 42 }, (_, i) => i % 6))
    const first = randInt(rng, n), shared = randInt(rng, LANDS.length)
    const lands = options.land === 'each' ? shuffle(rng, LANDS.map((_, i) => i)) : LANDS.map(() => shared)
    const state: BurgundyState = {
      players: players.map((_, seat) => {
        const place = (seat - first + n) % n
        const cells = Array<number>(37).fill(-1)
        cells[CENTER] = decks.castle.pop()!
        const mine = Array<number>(6).fill(0)
        for (const g of goods.splice(0, 3)) mine[g]!++
        return { land: lands[seat]!, cells, store: [-1, -1, -1], goods: mine, sold: Array<number>(6).fill(0), silver: 1, workers: place + 1, vp: 0, tally: [0, 0, 0], know: [], bonus: [], dice: [1, 1], used: [true, true], bought: false, pos: 0, stamp: n - place }
      }),
      ...(options.extVersion === 1 && options.xDutyDepot === true ? { duty: true } : {}),
      ...(options.extVersion === 1 && (options.xSalvage === 1 || options.xSalvage === 2) ? { salvageLimit: options.xSalvage } : {}),
      phase: 0, round: 0, step: 'roll', order: [], turn: 0, white: 0,
      depots: Array.from({ length: 6 }, () => ({ tiles: [], goods: [] })), black: [],
      piles: Array.from({ length: 5 }, (_, i) => goods.slice(i * 5, i * 5 + 5)),
      decks, blackDeck: shuffle(rng, black), pending: [],
      finished: Object.fromEntries(KINDS.map((k) => [k, []])) as unknown as Record<Kind, Seat[]>, final: null,
    }
    stock(state)
    state.order = turnOrder(state)
    return state
  },
  active: (s) => (s.step === 'over' ? [] : [s.step === 'roll' ? s.order[0]! : seatOf(s)]),
  validate,
  reduce(state, seat, action, ctx) {
    const s = draft(state)
    const events: GameEvent[] = []
    apply(s, seat, action, ctx.rand, events)
    return { state: s, events }
  },
  result(s) {
    if (s.step !== 'over') return null
    const empty = (p: Player) => p.cells.filter((c) => c === -1).length
    // 同分先比空格多（德文原版规则，英文版写成最少是误译），再比行动顺序靠后
    const rank = [...s.order.keys()].sort((a, b) => {
      const x = s.players[s.order[a]!]!, y = s.players[s.order[b]!]!
      return y.vp - x.vp || empty(y) - empty(x) || b - a
    })
    const best = s.order[rank[0]!]!
    return { winners: [best], scores: s.players.map((p) => p.vp), reason: `五个阶段结束，领地还剩 ${empty(s.players[best]!)} 格空地` }
  },
  ai: (view, seat, difficulty, rng) => chooseAction(view, seat, difficulty, rng),
  view: (s) => ({
    ...s,
    piles: s.piles.map((p, i) => (i > s.phase ? [] : p)),
    decks: Object.fromEntries(KINDS.map((k) => [k, []])) as unknown as Record<Kind, number[]>,
    blackDeck: [],
  }),
  score: (s, seat) => s.players[seat]!.vp,
}

export function draft(s: BurgundyState): BurgundyState {
  return {
    ...s,
    players: s.players.map((p) => ({ ...p, cells: [...p.cells], store: [...p.store], goods: [...p.goods], sold: [...p.sold], know: [...p.know], bonus: [...p.bonus], dice: [...p.dice], used: [...p.used], ...(p.tally ? { tally: [...p.tally] } : {}) })),
    depots: s.depots.map((d) => ({ tiles: [...d.tiles], goods: [...d.goods] })),
    black: [...s.black], pending: [...s.pending], order: [...s.order],
    finished: Object.fromEntries(KINDS.map((k) => [k, [...s.finished[k]]])) as Record<Kind, Seat[]>,
  }
}
function turnOrder(s: BurgundyState): Seat[] {
  return s.players.map((_, i) => i).sort((a, b) => s.players[b]!.pos - s.players[a]!.pos || s.players[b]!.stamp - s.players[a]!.stamp)
}
/** 阶段开始：清空并补满六个仓库与黑市，货物留在原地 */
function stock(s: BurgundyState) {
  const n = s.players.length
  const decks = Object.fromEntries(KINDS.map((k) => [k, [...s.decks[k]]])) as Record<Kind, number[]>
  s.depots = s.depots.map((d, i) => ({
    goods: d.goods,
    tiles: DEPOT_SLOTS[i]!.slice(0, n).map((kind, slot) => decks[n === 3 && i === 5 && slot === 2 && s.phase % 2 ? 'mine' : kind].pop() ?? -1),
  }))
  s.black = s.blackDeck.slice(-2 * n)
  s.blackDeck = s.blackDeck.slice(0, -2 * n)
  s.decks = decks
}

// ================= 合法性 =================

function takeReason(s: BurgundyState, p: Player, tile: unknown, drop: unknown): string | null {
  if (!isTile(tile)) return '没有这块板块'
  if (drop !== null && ![0, 1, 2].includes(drop as number)) return '暂存位置不对'
  if (freeSlot(p) === -1 && drop === null) return '暂存区满了，先选一块丢掉'
  if (freeSlot(p) !== -1 && drop !== null) return '暂存区还有空位，不用丢'
  return depotOf(s, tile) === -1 && !s.black.includes(tile) ? '这块板块已经被拿走了' : null
}
function validate(s: BurgundyState, seat: Seat, action: BurgundyAction): string | null {
  if (s.step === 'over') return '对局已经结束'
  if (!action || typeof action !== 'object') return '动作格式不对'
  if (s.step === 'roll') return action.type !== 'roll' ? '先掷骰' : seat === s.order[0] ? null : '等先手玩家掷骰'
  if (seat !== seatOf(s)) return '还没轮到你'
  const p = s.players[seat]!, top = s.pending.at(-1)
  if (action.type === 'roll') return '这一轮已经掷过了'
  if (action.type === 'salvage') {
    if (top || !p.salvage || p.used.every(Boolean)) return '本次不能拆料'
    return Number.isInteger(action.slot) && (p.store[action.slot] ?? -1) >= 0 ? null : '请选择暂存区的板块'
  }
  if (action.type === 'end') return top ? '先处理完连锁效果' : null
  if (action.type === 'skip') return top ? null : '没有可以放弃的效果'
  if (action.type === 'ship') {
    if (top?.type !== 'ship') return '现在不能搬货物'
    if (![0, 1, 2, 3, 4, 5].includes(action.depot)) return '没有这个仓库'
    return shipLoad(s, p, action.depot).some(Boolean) ? null : '这里没有能装走的货物'
  }
  if (action.type === 'buy') {
    if (top) return '先处理完连锁效果'
    if (p.bought) return '每回合只能买一块'
    if (p.silver < 2) return '银不够，需要 2 银'
    return takeReason(s, p, action.tile, action.drop) ?? (canBuyFrom(s, p).includes(action.tile) ? null : '只能从中央黑市买')
  }
  // 其余动作要么用骰子，要么由连锁效果给出
  const free = action.die === -1
  if (free ? !top : top) return free ? '现在没有额外动作' : '先处理完连锁效果'
  if (!free && action.die !== 0 && action.die !== 1) return '骰子不对'
  if (!free && p.used[action.die]) return '这颗骰子已经用过了'
  const allow = (type: Pending['type']) => !free || top!.type === 'castle' || top!.type === type
  const pay = (target: number, purpose: Purpose) => (free || adjustCost(p, p.dice[action.die]!, target, purpose) <= p.workers ? null : '工人不够，调不到这个点数')
  switch (action.type) {
    case 'workers': return !free || top!.type === 'castle' ? null : '这个效果不能雇工人'
    case 'sell':
      if (!allow('sell')) return '这个效果不能卖货'
      if (![0, 1, 2, 3, 4, 5].includes(action.good) || !p.goods[action.good]) return '你没有这种货物'
      return pay(action.good + 1, 'sell')
    case 'take': {
      if (!allow('take')) return '这个效果不能拿板块'
      const bad = takeReason(s, p, action.tile, action.drop)
      if (bad) return bad
      const depot = depotOf(s, action.tile)
      if (depot === -1) return '黑市的板块要花 2 银买'
      if (free && top!.type === 'take' && !top!.kinds.includes(TILES[action.tile]!.kind)) return '这个效果不能拿这类板块'
      return pay(depot + 1, 'take')
    }
    case 'place': {
      if (!allow('place')) return '这个效果不能放板块'
      if (![0, 1, 2].includes(action.slot) || p.store[action.slot] === -1) return '暂存区这里没有板块'
      if (!Number.isInteger(action.at) || action.at < 0 || action.at >= 37) return '位置不对'
      const tile = p.store[action.slot]!
      return fitReason(p, tile, action.at) ?? pay(LANDS[p.land]!.dice[action.at]!, TILES[tile]!.kind)
    }
    default: return '不认识的动作'
  }
}

// ================= 执行 =================

export function apply(s: BurgundyState, seat: Seat, action: BurgundyAction, rand: number, events: GameEvent[]) {
  if (action.type === 'roll') { roll(s, rand, events); return }
  const p = s.players[seat]!
  const free = 'die' in action && action.die === -1
  const spend = (target: number, purpose: Purpose) => {
    if (!('die' in action) || free) return
    const cost = adjustCost(p, p.dice[action.die]!, target, purpose)
    p.workers -= cost
    p.used[action.die] = true
    if (cost) events.push({ type: 'adjust', seat, die: action.die, from: p.dice[action.die], to: target, cost })
  }
  if (free || action.type === 'ship' || action.type === 'skip') s.pending.pop()
  switch (action.type) {
    case 'salvage':
      events.push({ type: 'drop', seat, tile: p.store[action.slot] })
      p.store[action.slot] = -1
      p.salvage!--
      gain(p, seat, 'workers', 2, '拆料', events)
      break
    case 'workers': {
      if (!free) p.used[action.die] = true
      gain(p, seat, 'workers', has(p, WORK_FOUR) ? 4 : 2, '雇工人', events)
      if (has(p, WORK_SILVER)) gain(p, seat, 'silver', 1, '工钱', events)
      break
    }
    case 'sell':
      spend(action.good + 1, 'sell')
      sell(s, p, seat, action.good, events)
      break
    case 'take':
      if (s.duty && !free && p.dice[action.die] === s.white && depotOf(s, action.tile) + 1 === s.white) {
        s.duty = false
        gain(p, seat, 'workers', 1, '当班仓库', events)
      }
      spend(depotOf(s, action.tile) + 1, 'take')
      pickUp(s, p, seat, action.tile, action.drop, events)
      break
    case 'buy':
      p.silver -= 2
      p.bought = true
      events.push({ type: 'buy', seat })
      pickUp(s, p, seat, action.tile, action.drop, events)
      break
    case 'place': {
      const tile = p.store[action.slot]!
      spend(LANDS[p.land]!.dice[action.at]!, TILES[tile]!.kind)
      p.store[action.slot] = -1
      place(s, p, seat, tile, action.at, action.slot, events)
      break
    }
    case 'ship': {
      const load = shipLoad(s, p, action.depot)
      for (const d of has(p, SHIP_TWO) ? [action.depot, (action.depot + 1) % 6] : [action.depot]) s.depots[d]!.goods = s.depots[d]!.goods.filter((g) => !load[g])
      load.forEach((n, g) => { p.goods[g]! += n })
      events.push({ type: 'load', seat, depot: action.depot, goods: load })
      break
    }
    case 'skip': events.push({ type: 'skip', seat }); break
    case 'end': nextTurn(s, events); return
  }
  settle(s, seat, events)
}
const PLACED = 0, FILLED = 1, SOLD = 2
function gain(p: Player, seat: Seat, what: 'vp' | 'silver' | 'workers', n: number, why: string, events: GameEvent[], part = PLACED) {
  if (!n) return
  p[what] += n
  if (what === 'vp' && p.tally) p.tally[part]! += n
  events.push({ type: 'gain', seat, what, n, why })
}
function roll(s: BurgundyState, rand: number, events: GameEvent[]) {
  const rng = rngFrom(rand)
  for (const p of s.players) { p.dice = [rollDie(rng), rollDie(rng)]; p.used = [false, false]; p.bought = false }
  s.white = rollDie(rng)
  if (s.duty !== undefined) s.duty = true
  if (s.salvageLimit && s.round === 0) for (const p of s.players) p.salvage = s.salvageLimit
  const good = s.piles[s.phase]![s.round]
  if (good !== undefined) s.depots[s.white - 1]!.goods.push(good)
  s.step = 'act'
  s.turn = 0
  events.push({ type: 'roll', dice: s.players.map((p) => p.dice), white: s.white, good: good ?? null })
}
function pickUp(s: BurgundyState, p: Player, seat: Seat, tile: number, drop: number | null, events: GameEvent[]) {
  const depot = depotOf(s, tile), from = depot === -1 ? s.black : s.depots[depot]!.tiles
  from[from.indexOf(tile)] = -1
  if (drop !== null) { events.push({ type: 'drop', seat, tile: p.store[drop] }); p.store[drop] = -1 }
  const slot = freeSlot(p)
  p.store[slot] = tile
  events.push({ type: 'take', seat, tile, depot, slot })
}
function sell(s: BurgundyState, p: Player, seat: Seat, good: number, events: GameEvent[]) {
  const n = p.goods[good]!
  p.goods[good] = 0
  p.sold[good]! += n
  events.push({ type: 'sell', seat, good, n })
  gain(p, seat, 'vp', n * sellRate(s), `卖出 ${n} 块货物`, events, SOLD)
  gain(p, seat, 'silver', has(p, SELL_SILVER) ? 2 : 1, '货款', events)
  if (has(p, SELL_WORKER)) gain(p, seat, 'workers', 1, '脚夫', events)
}
function place(s: BurgundyState, p: Player, seat: Seat, tile: number, at: number, slot: number, events: GameEvent[]) {
  const land = LANDS[p.land]!, t = TILES[tile]!
  p.cells[at] = tile
  events.push({ type: 'place', seat, tile, at, slot })
  const region = land.regions[land.regionOf[at]!]!
  if (t.kind === 'pasture') {
    const herd = region.filter((c) => p.cells[c] !== -1 && TILES[p.cells[c]!]!.sub === t.sub)
    gain(p, seat, 'vp', herd.reduce((sum, c) => sum + TILES[p.cells[c]!]!.n + (has(p, HERD_PLUS) ? 1 : 0), 0), herd.length > 1 ? `牧场连计 ${herd.length} 块` : '牧场', events)
  }
  if (t.kind === 'cloister') p.know.push(t.sub)
  if (region.every((c) => p.cells[c] !== -1)) {
    events.push({ type: 'region', seat, cells: region })
    gain(p, seat, 'vp', AREA[region.length]! + PHASE_BONUS[s.phase]!, `填满 ${region.length} 格区域 +${AREA[region.length]}，阶段分 +${PHASE_BONUS[s.phase]}`, events, FILLED)
    const done = s.finished[t.kind]
    if (land.byKind[t.kind].every((c) => p.cells[c] !== -1)) {
      done.push(seat)
      const n = s.players.length
      if (done.length <= 2) {
        p.bonus.push({ kind: t.kind, big: done.length === 1 })
        gain(p, seat, 'vp', done.length === 1 ? n + 3 : n, done.length === 1 ? '首个填满这种颜色' : '第二个填满这种颜色', events, FILLED)
      }
    }
  }
  if (t.kind === 'castle') s.pending.push({ type: 'castle' })
  if (t.kind === 'ship') {
    p.pos++
    p.stamp = 1 + Math.max(...s.players.map((x) => x.stamp))
    events.push({ type: 'sail', seat, pos: p.pos })
    s.pending.push({ type: 'ship' })
  }
  if (t.kind === 'building') {
    if (t.sub === WAREHOUSE) s.pending.push({ type: 'sell' })
    if (t.sub === CARPENTER) s.pending.push({ type: 'take', kinds: ['building'] })
    if (t.sub === CHURCH) s.pending.push({ type: 'take', kinds: ['castle', 'mine', 'cloister'] })
    if (t.sub === MARKET) s.pending.push({ type: 'take', kinds: ['ship', 'pasture'] })
    if (t.sub === INN) gain(p, seat, 'workers', 4, '客栈', events)
    if (t.sub === BANK) gain(p, seat, 'silver', 2, '钱庄', events)
    if (t.sub === CITY_HALL) s.pending.push({ type: 'place' })
    if (t.sub === TOWER) gain(p, seat, 'vp', 4, '瞭望塔', events)
  }
}
/** 连锁效果是否还有可执行的选择 */
export function usable(s: BurgundyState, p: Player, e: Pending): boolean {
  if (e.type === 'castle') return true
  if (e.type === 'take') return s.depots.some((d) => d.tiles.some((t) => t !== -1 && e.kinds.includes(TILES[t]!.kind)))
  if (e.type === 'sell') return p.goods.some(Boolean)
  if (e.type === 'ship') return s.depots.some((_, d) => shipLoad(s, p, d).some(Boolean))
  return p.store.some((t) => t !== -1 && p.cells.some((_, at) => !fitReason(p, t, at)))
}
/** 去掉已经没有选择的连锁效果；骰子用完又买不了板块时自动轮到下一位 */
function settle(s: BurgundyState, seat: Seat, events: GameEvent[]) {
  const p = s.players[seat]!
  while (s.pending.length && !usable(s, p, s.pending.at(-1)!)) events.push({ type: 'fizzle', seat, effect: s.pending.pop()!.type })
  if (s.pending.length) { events.push({ type: 'pending', seat, effect: s.pending.at(-1)! }); return }
  if (p.used.every(Boolean) && (p.bought || p.silver < 2 || !canBuyFrom(s, p).length)) nextTurn(s, events)
}
function nextTurn(s: BurgundyState, events: GameEvent[]) {
  if (++s.turn < s.order.length) return
  s.turn = 0
  s.round++
  if (s.round === 5) {
    s.players.forEach((p, seat) => {
      const mines = p.cells.filter((c) => c !== -1 && TILES[c]!.kind === 'mine').length
      gain(p, seat, 'silver', mines, '矿场', events)
      if (has(p, MINE_WORKER)) gain(p, seat, 'workers', mines, '矿工会', events)
    })
    if (s.phase === 4) { finish(s, events); return }
    s.round = 0
    s.phase++
    stock(s)
    events.push({ type: 'phase', phase: s.phase })
  }
  s.order = turnOrder(s)
  s.step = 'roll'
}
export function cloisterScore(p: Player): number {
  const count = (test: (t: (typeof TILES)[number]) => boolean) => p.cells.filter((c) => c !== -1 && test(TILES[c]!)).length
  let sum = 0
  for (const k of p.know) {
    if (k === END_SOLD_TYPES) sum += 3 * p.sold.filter(Boolean).length
    else if (k === END_SOLD) sum += p.sold.reduce((a, b) => a + b, 0)
    else if (k === END_BONUS) sum += 2 * p.bonus.length
    else if (k === END_ANIMALS) sum += 4 * new Set(p.cells.filter((c) => c !== -1 && TILES[c]!.kind === 'pasture').map((c) => TILES[c]!.sub)).size
    else if (k >= END_BUILDING && k < END_ANIMALS) sum += 4 * count((t) => t.kind === 'building' && t.sub === k - END_BUILDING)
  }
  return sum
}
function finish(s: BurgundyState, events: GameEvent[]) {
  s.final = s.players.map((p, seat) => {
    const f = { goods: p.goods.reduce((a, b) => a + b, 0), silver: p.silver, workers: Math.floor(p.workers / 2), cloister: cloisterScore(p) }
    p.vp += f.goods + f.silver + f.workers + f.cloister
    events.push({ type: 'final', seat, ...f })
    return f
  })
  // 最后一轮放的船也算数：平局比行动顺序，要用放完以后的
  s.order = turnOrder(s)
  s.step = 'over'
}

/** 当前玩家的全部合法动作（暂存区满时，每种可丢弃的选择各算一个动作） */
export function legalActions(s: BurgundyState, seat: Seat): BurgundyAction[] {
  if (s.step === 'over') return []
  if (s.step === 'roll') return seat === s.order[0] ? [{ type: 'roll' }] : []
  const out: BurgundyAction[] = []
  const p = s.players[seat]!, top = s.pending.at(-1), land = LANDS[p.land]!
  const drops: Array<number | null> = freeSlot(p) === -1 ? [0, 1, 2] : [null]
  if (!top && p.salvage && !p.used.every(Boolean)) p.store.forEach((t, slot) => {
    if (t !== -1) out.push({ type: 'salvage', slot })
  })
  const dice = top ? [-1] : [0, 1].filter((d) => !p.used[d])
  const ok = (die: number, target: number, purpose: Purpose) => die === -1 || adjustCost(p, p.dice[die]!, target, purpose) <= p.workers
  const allow = (type: Pending['type']) => !top || top.type === 'castle' || top.type === type
  if (top?.type === 'ship') for (let d = 0; d < 6; d++) if (shipLoad(s, p, d).some(Boolean)) out.push({ type: 'ship', depot: d })
  const spots = allow('place') ? p.store.map((t) => (t === -1 ? [] : land.byKind[TILES[t]!.kind].filter((at) => !fitReason(p, t, at)))) : []
  for (const die of dice) {
    if (!top || top.type === 'castle') out.push({ type: 'workers', die })
    if (allow('sell')) for (let good = 0; good < 6; good++) if (p.goods[good] && ok(die, good + 1, 'sell')) out.push({ type: 'sell', die, good })
    if (allow('take')) s.depots.forEach((d, i) => {
      if (!ok(die, i + 1, 'take')) return
      for (const tile of d.tiles) if (tile !== -1 && (top?.type !== 'take' || top.kinds.includes(TILES[tile]!.kind))) for (const drop of drops) out.push({ type: 'take', die, tile, drop })
    })
    spots.forEach((cells, slot) => { for (const at of cells) if (ok(die, land.dice[at]!, land.kinds[at]!)) out.push({ type: 'place', die, slot, at }) })
  }
  if (top) out.push({ type: 'skip' })
  else {
    if (!p.bought && p.silver >= 2) for (const tile of canBuyFrom(s, p)) for (const drop of drops) out.push({ type: 'buy', tile, drop })
    out.push({ type: 'end' })
  }
  return out
}
