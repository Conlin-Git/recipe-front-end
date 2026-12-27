/** 局面类型与规则判断：引擎、AI、界面、解说共用。 */
import type { Seat } from '../core/types'
import { CITIES, TOUCH, otherEnd, type Color, COLOR_NAME, COLORS, KINDS, LOCO, POINTS, TICKETS, trackLabel, TRACKS } from './data'
import { connected } from './graph'

export const TRAINS = 30
export const START_CARDS = 4
export const MARKET = 5
export const OFFER = 3
/** 剩这么多节或更少，进入最后一轮 */
export const LOW = 2
/** 这么多人以内，双轨只能用其中一条 */
export const NARROW = 3
/** 明牌里出现这么多张机车就重翻 */
export const FLUSH = 3

export interface Player {
  interline?: number
  trains: number
  /** 占线路得到的分，随时公开 */
  score: number
  /** 按颜色的张数；别人的为 null */
  hand: number[] | null
  cards: number
  /** 别人的为 null；终局全部翻开 */
  tickets: number[] | null
  ticketCount: number
  /** 刚抽到、还没决定留哪些的车票；别人的为 null */
  offer: number[] | null
  offerCount: number
  /** 从明牌区拿走、还没打出去的牌，按颜色：大家都看见过，属于公开信息 */
  seen: number[]
}
export interface Tally {
  rail: number
  gained: number
  /** 负数或 0 */
  lost: number
  bonus: number
  /** 环球旅客加的分；没开这条房规时没有这一项 */
  globe?: number
  total: number
  /** 完成的车票编号 */
  made: number[]
  longest: number
  /** 组成最长路的线路，按走的顺序 */
  trail: number[]
}
/** setup 开局选票；turn 三选一；second 还要再摸一张；tickets 在挑刚抽的车票 */
export type Phase = 'setup' | 'turn' | 'second' | 'tickets' | 'over'
export interface RailState {
  hub?: { city: number; bonus: number; winner: Seat | null }
  phase: Phase
  turn: Seat
  players: Player[]
  /** 每条线路被谁占了 */
  owner: Array<Seat | null>
  /** 五张明牌，牌不够时有空位 */
  market: Array<number | null>
  /** 牌堆内容只有引擎知道，界面拿到的是空数组 */
  deck: number[]
  deckLeft: number
  /** 弃牌按颜色计数，公开 */
  discard: number[]
  pile: number[]
  pileLeft: number
  /** 最后一轮还剩几个回合；没触发时为 null */
  lastTurns: number | null
  lastBy: Seat | null
  /** 连续跳过的人数 */
  passes: number
  /** 已经走完的回合数 */
  turns: number
  tally: Tally[] | null
  /** 环球旅客房规；更新前开的局没有这个字段 */
  globe?: boolean
}
export interface RailOptions { trains: number; globe: boolean; extVersion?: number; xHubBonus?: number; xInterline?: number }
export type RailAction =
  | { type: 'take'; slot: number }
  | { type: 'deck' }
  | { type: 'claim'; track: number; color: Color | null; locos: number; pair?: Color }
  | { type: 'tickets' }
  | { type: 'keep'; tickets: number[] }
  | { type: 'pass' }

export const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)
export const ownedBy = (s: Pick<RailState, 'owner'>, seat: Seat) => TRACKS.filter((t) => s.owner[t.id] === seat).map((t) => t.id)
export const isMade = (s: Pick<RailState, 'owner'>, seat: Seat, ticket: number) => connected(ownedBy(s, seat), TICKETS[ticket]!.a, TICKETS[ticket]!.b)
export const minKeep = (s: RailState, seat: Seat) => Math.min(s.phase === 'setup' ? 2 : 1, s.players[seat]!.offerCount)

/** 还能不能从牌堆摸：牌堆空了会把弃牌洗回去 */
export const canDeck = (s: RailState) => s.deckLeft + sum(s.discard) > 0
/** 明牌的第几格不能拿的原因 */
export function takeReason(s: RailState, slot: number): string | null {
  const card = s.market[slot]
  if (card === null || card === undefined) return '这里没有牌'
  if (s.phase === 'second' && card === LOCO) return '第二张不能拿明牌里的彩虹机车'
  return null
}
export const canDraw = (s: RailState) => canDeck(s) || s.market.some((_, i) => !takeReason(s, i))

/** 这条线路对这位玩家来说已经占不了的原因：只看归属和车厢，不看手牌 */
export function trackReason(s: Pick<RailState, 'owner' | 'players'>, seat: Seat, id: number): string | null {
  const track = TRACKS[id]!, holder = s.owner[id]
  if (holder !== null && holder !== undefined) return holder === seat ? '这条线路已经是你的了' : `已经被 @${holder} 占了`
  const twin = track.twin === null ? null : s.owner[track.twin]
  if (twin === seat) return '双轨里你已经占了另一条，不能两条都要'
  if (twin !== null && twin !== undefined && s.players.length <= NARROW) return `${NARROW} 人以内双轨只能用一条，另一条已经被 @${twin} 占了`
  const { trains } = s.players[seat]!
  return trains < track.len ? `要放 ${track.len} 节车厢，你只剩 ${trains} 节` : null
}

/** 双轨只算一个邻城。 */
export const HUBS = TOUCH.flatMap((routes, city) => new Set(routes.map(id => otherEnd(TRACKS[id]!, city))).size >= 3 ? [city] : [])
export function hubCount(s: RailState, seat: Seat, projected?: number) {
  if (!s.hub) return 0
  const city = s.hub.city
  const lines = TOUCH[city]!.filter(id => s.owner[id] === seat || projected === id)
  return new Set(lines.map(id => otherEnd(TRACKS[id]!, city))).size
}
export const hubBonus = (s: RailState, seat: Seat, projected?: number) => s.hub?.winner === null && hubCount(s, seat, projected) >= 2 ? s.hub.bonus : 0

export interface Payment { color: Color | null; locos: number; pair?: Color }
/** 用这手牌占这条线路的所有付法，机车用得少的在前；全用机车时 color 为 null */
export function payments(hand: readonly number[], id: number, interline = 0): Payment[] {
  const { len, color } = TRACKS[id]!, wild = hand[LOCO]!, out: Payment[] = []
  for (let locos = 0; locos < len; locos++) {
    if (locos > wild) break
    for (const c of color === null ? COLORS : [color]) if (hand[c]! >= len - locos) out.push({ color: c, locos })
  }
  if (wild >= len) out.push({ color: null, locos: len })
  if (interline > 0 && len >= 3) {
    for (const c of color === null ? COLORS : [color]) {
      if (hand[c]! < len - 1) continue
      for (const pair of COLORS) if (pair !== c && hand[pair]! >= 2) out.push({color:c, locos:0, pair})
    }
  }
  return out
}
/** 付不起时差什么：灰色线路按手里最多的那种算 */
export function shortfall(hand: readonly number[], id: number): string {
  const { len, color } = TRACKS[id]!, wild = hand[LOCO]!
  const best = color ?? COLORS.reduce((a, b) => (hand[b]! > hand[a]! ? b : a))
  const miss = len - hand[best]! - wild
  return color === null ? `要 ${len} 张同色车厢，你最多凑出 ${hand[best]! + wild} 张，还差 ${miss} 张` : `要 ${len} 张${COLOR_NAME[color]}色车厢，还差 ${miss} 张${COLOR_NAME[color]}色或彩虹机车`
}
/** 现在能不能占：先看线路，再看手牌 */
export function claimReason(s: RailState, seat: Seat, id: number): string | null {
  const why = trackReason(s, seat, id)
  if (why) return why
  const { hand } = s.players[seat]!
  return hand && !payments(hand, id, s.players[seat]!.interline).length ? shortfall(hand, id) : null
}
export const claimable = (s: RailState, seat: Seat) => TRACKS.filter((t) => !claimReason(s, seat, t.id)).map((t) => t.id)
/** 三件事都做不了才能跳过 */
export function passReason(s: RailState, seat: Seat): string | null {
  if (s.phase !== 'turn') return '现在不能跳过'
  if (canDraw(s)) return '还有车厢牌可以摸，不能跳过'
  if (s.pileLeft > 0) return '还有车票可以抽，不能跳过'
  return claimable(s, seat).length ? '你还能占线路，不能跳过' : null
}

/** 打出的牌按颜色计数 */
export function spend(track: number, pay: Payment): number[] {
  const out = Array<number>(KINDS).fill(0)
  out[LOCO] = pay.locos
  if (pay.color !== null) out[pay.color] = TRACKS[track]!.len - pay.locos - Number(pay.pair !== undefined)
  if (pay.pair !== undefined) out[pay.pair] = 2
  return out
}
export const payText = (track: number, pay: Payment) => {
  const plain = TRACKS[track]!.len - pay.locos
  if (pay.pair !== undefined && pay.color !== null) return (plain - 1) + ' 张' + COLOR_NAME[pay.color] + '加 2 张' + COLOR_NAME[pay.pair]
  return [plain && pay.color !== null ? `${plain} 张${COLOR_NAME[pay.color]}` : '', pay.locos ? `${pay.locos} 张机车` : ''].filter(Boolean).join('加 ')
}
export const trackText = (id: number) => `${trackLabel(id)}（${TRACKS[id]!.color === null ? '灰' : COLOR_NAME[TRACKS[id]!.color!]}色 ${TRACKS[id]!.len} 节，${POINTS[TRACKS[id]!.len]} 分）`
export const cityName = (c: number) => CITIES[c]!.name
