/** 牌库、平分与塌方概率：引擎、AI、界面和解说共用。 */
import type { Seat } from '../core/types'
import { waiting, type Picks } from '../shared/simultaneous'

export const ROUNDS = 5
export const GEMS = [1, 2, 3, 4, 5, 5, 7, 7, 9, 11, 11, 13, 14, 15, 17] as const
export const TRAPS = ['snake', 'spider', 'mummy', 'rock', 'fire'] as const
export type Trap = (typeof TRAPS)[number]
export const TRAP_NAME: Record<Trap, string> = { snake: '毒蛇', spider: '蜘蛛', mummy: '木乃伊', rock: '落石', fire: '火焰' }
/** 每种陷阱开局的张数 */
export const TRAP_COPIES = 3
/** 五件遗物，每轮洗入一件；没翻到的留在牌堆里，翻到了没人带走的移除 */
export const RELIC_NAME = ['太阳金盘', '羽蛇金像', '翡翠面具', '黄金羊驼', '月亮圣杯'] as const

export type Card = { kind: 'gem'; value: number } | { kind: 'trap'; trap: Trap } | { kind: 'relic'; id: number }
/** 铺在路上的牌。left：还留在牌上的宝石数；遗物牌为 1 表示还在，0 表示已被带走 */
export type Tile = Card & { left: number }
export type Choice = 'go' | 'back' | 'pouch'
export interface Relic { id: number; points: number }
/** 一轮的结局，留给终局明细和「上一轮怎么结束的」 */
export interface RoundLog {
  /** collapse 塌方；home 全员回营；empty 牌翻完，剩下的人一起走出来 */
  end: 'collapse' | 'home' | 'empty'
  trap: Trap | null
  /** 一共翻了几张 */
  depth: number
  /** 按座位：这一轮落袋的宝石、因塌方丢掉的宝石 */
  gains: number[]
  lost: number[]
  /** 没人带走、留在洞里的宝石 */
  left: number
}
export interface IncanOptions {
  extVersion?: 1
  xSafePouch?: boolean
  xRopeBridge?: 0 | 1 | 2
  /** 每步决定的限时秒数，0 为不限 */
  limit: number
  /** 新版遗物房规：分值跟着遗物走，不看先后。更新前开的局没有这个字段 */
  fixed?: boolean
  openCamp?: boolean
}
export interface IncanState {
  bridgeUsed?: boolean
  pouches?: boolean[]
  options: IncanOptions
  phase: 'choose' | 'over'
  /** 第几轮，从 1 开始 */
  round: number
  /** 未翻的探险牌，从末尾翻起。脱敏后为空，只看 deckLeft */
  deck: Card[]
  deckLeft: number
  path: Tile[]
  /** 按座位：是否还在洞里 */
  inside: boolean[]
  /** 按座位：本轮拿到、还没落袋的宝石 */
  hand: number[]
  /** 按座位：营地里已落袋的宝石 */
  camp: number[]
  relics: Relic[][]
  /** 已永久移除的陷阱，同一种可能出现多次 */
  removed: Trap[]
  /** 前几轮洗进来、到这一轮开始时还没翻到的遗物。更新前开的局没有这个字段 */
  carried?: number[]
  picks: Picks<Choice>
  /** 这一步的截止时间，不限时为 null */
  dueAt: number | null
  log: RoundLog[]
}
export type IncanAction = { type: Choice }

export const seatsOf = (s: IncanState): Seat[] => s.inside.map((_, seat) => seat)
export const insiders = (s: IncanState): Seat[] => seatsOf(s).filter((seat) => s.inside[seat])
export const gemsLeft = (path: readonly Tile[]) => path.reduce((n, t) => n + (t.kind === 'gem' ? t.left : 0), 0)
export const relicsLeft = (path: readonly Tile[]) => path.filter((t) => t.kind === 'relic' && t.left > 0).length
export const relicsTaken = (s: IncanState) => s.relics.reduce((n, list) => n + list.length, 0)
/** 还埋在牌堆里的遗物。翻开过的都摆在路上，所以这是公开信息 */
export const relicsHidden = (s: IncanState) => [...(s.carried ?? []), s.round - 1].filter((id) => !s.path.some((t) => t.kind === 'relic' && t.id === id))
/** 全场第 nth 件被带走的遗物值几分，从 1 数起 */
export const relicPoints = (nth: number) => (nth <= 3 ? 5 : 10)
/** 新版遗物的分值，按遗物编号，也就是洗进来的轮次 */
export const RELIC_VALUE = [5, 7, 8, 10, 12] as const
/** 编号 id 的遗物作为全场第 nth 件被带走时值几分 */
export const relicValue = (s: Pick<IncanState, 'options'>, id: number, nth: number) => (s.options.fixed ? RELIC_VALUE[id]! : relicPoints(nth))
/** 独自回营时，路上的遗物一共值几分 */
export function relicPrize(s: IncanState): number {
  let sum = 0, nth = relicsTaken(s)
  for (const t of s.path) if (t.kind === 'relic' && t.left) sum += relicValue(s, t.id, ++nth)
  return sum
}
export const relicScore = (s: IncanState, seat: Seat) => (s.relics[seat] ?? []).reduce((n, r) => n + r.points, 0)
export const totalOf = (s: IncanState, seat: Seat) => (s.camp[seat] ?? 0) + relicScore(s, seat)
export const seen = (path: readonly Tile[], trap: Trap) => path.filter((t) => t.kind === 'trap' && t.trap === trap).length
export const canPouch = (s: IncanState, seat: Seat) => !!s.pouches?.[seat] && s.phase === 'choose' && !!s.inside[seat] && s.hand[seat]! >= 2 && TRAPS.filter(t => seen(s.path, t)).length >= 2
export const bridgeSupply = (s: IncanState) => s.bridgeUsed ? 0 : s.options.xRopeBridge ?? 0
/** 这一轮洗牌之前就已经永久移除的张数。刚塌方的那张还摆在路上，不重复计算 */
export const goneBefore = (s: IncanState, trap: Trap) => s.removed.filter((t) => t === trap).length - (seen(s.path, trap) > 1 ? 1 : 0)
/** 某种陷阱在牌堆里还剩几张：开局 3 张，减去移除的和已经翻开的 */
export const trapLeft = (s: IncanState, trap: Trap) => TRAP_COPIES - goneBefore(s, trap) - seen(s.path, trap)

/** 再翻一张会塌方的概率。只用公开信息：翻开的、移除的都看得见，剩下的必然在牌堆里 */
export function risk(s: IncanState) {
  const threats = TRAPS.filter((t) => seen(s.path, t) > 0).map((trap) => ({ trap, count: trapLeft(s, trap) })).filter((t) => t.count > 0)
  const bad = threats.reduce((n, t) => n + t.count, 0)
  return { threats, bad, chance: s.deckLeft ? bad / s.deckLeft : 0 }
}
/** 牌堆里还没翻出来的牌（不含顺序），由公开信息推出 */
export function unseen(s: IncanState): Card[] {
  const gems = [...GEMS] as number[]
  for (const t of s.path) if (t.kind === 'gem') gems.splice(gems.indexOf(t.value), 1)
  const cards: Card[] = gems.map((value) => ({ kind: 'gem', value }))
  for (const trap of TRAPS) for (let i = trapLeft(s, trap); i > 0; i--) cards.push({ kind: 'trap', trap })
  for (const id of relicsHidden(s)) cards.push({ kind: 'relic', id })
  return cards
}
/** 还没做决定的座位；结束后为空 */
export const pending = (s: IncanState): Seat[] => (s.phase === 'over' ? [] : waiting(s.picks))
export const percent = (chance: number) => (chance > 0 && chance < 0.01 ? '不到 1%' : `${Math.round(chance * 100)}%`)
/** 一轮是怎么结束的 */
export function endText(log: RoundLog): string {
  if (log.end === 'collapse') return `翻到第 ${log.depth} 张，第 2 张${TRAP_NAME[log.trap!]}引发塌方`
  return log.end === 'home' ? `翻了 ${log.depth} 张，全员回营` : `${log.depth} 张全部翻完，剩下的人一起走出山洞`
}
