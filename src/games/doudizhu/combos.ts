/** 斗地主牌型：识别、比较、列出所有能压过上家的方案。只看点数，花色不分大小。 */
import { isJoker, pointOf } from '../shared/cards'

export type Kind =
  | 'single' | 'pair' | 'triple' | 'triple1' | 'triple2' | 'straight' | 'pairs'
  | 'plane' | 'plane1' | 'plane2' | 'four2' | 'four22' | 'bomb' | 'rocket'
/** 同牌型、同组数才能比大小，比的是主体最大的点数 */
export interface Combo {
  kind: Kind
  /** 主体最大的点数；王炸是 17 */
  rank: number
  /** 主体有几组：顺子是张数，连对是对数，飞机是三张的组数，其余为 1 */
  len: number
}
export const TWO = 15, SMALL = 16, BIG = 17
/** 顺子、连对、飞机最大到 A */
const ACE = 14

/** 大小：3–10 按点数，J 11、Q 12、K 13、A 14、2 是 15、小王 16、大王 17 */
export const rankOf = (card: string) => (isJoker(card) ? pointOf(card) + 1 : card[1] === '2' ? TWO : pointOf(card))
const FACE: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2', 16: '小王', 17: '大王' }
export const rankName = (rank: number) => FACE[rank] ?? String(rank)
const SUIT_ORDER = 'SHDC'
/** 手牌从大到小排，同点数按黑红方梅 */
export const sortCards = (cards: readonly string[]) => [...cards].sort((a, b) => rankOf(b) - rankOf(a) || SUIT_ORDER.indexOf(a[0]!) - SUIT_ORDER.indexOf(b[0]!))
/** 每个点数有几张，下标就是点数（3–17） */
export function tally(cards: readonly string[]): number[] {
  const count = Array<number>(18).fill(0)
  for (const card of cards) count[rankOf(card)]!++
  return count
}

/** 主体每组几张；带的是单还是对、带几份 */
const BODY: Record<Kind, number> = { single: 1, pair: 2, triple: 3, triple1: 3, triple2: 3, straight: 1, pairs: 2, plane: 3, plane1: 3, plane2: 3, four2: 4, four22: 4, bomb: 4, rocket: 1 }
const WING: Partial<Record<Kind, 1 | 2>> = { triple1: 1, triple2: 2, plane1: 1, plane2: 2, four2: 1, four22: 2 }
export const bodyOf = (kind: Kind) => BODY[kind]
/** 带的每一份是几张：1 单、2 对、0 不带 */
export const wingOf = (kind: Kind) => WING[kind] ?? 0
export const wingCount = ({ kind, len }: Combo) => (kind === 'four2' || kind === 'four22' ? 2 : WING[kind] ? len : 0)
export const sizeOf = (combo: Combo) => (combo.kind === 'rocket' ? 2 : BODY[combo.kind] * combo.len + wingOf(combo.kind) * wingCount(combo))
export const isBomb = (kind: Kind) => kind === 'bomb' || kind === 'rocket'

/**
 * 这手牌的全部读法，首出时用第一种；凑不成牌型返回空数组。
 *
 * 带牌的判定：
 * - 带的牌不能和主体同点数。所以 3333 只是炸弹，不是三带一；3333 444 5 也不能算飞机带单。
 * - 带的单张之间、对子之间可以同点数：333444 带 55、333444 带 55 55、四张带一对都成立；大小王也可以一起被带走。
 * - 333444555666 这种有两种读法：四组不带的飞机，或者 444555666 带 3、3、3。首出按前一种，跟牌按能压过上家的那种。
 */
export function readings(cards: readonly string[]): Combo[] {
  const n = cards.length, count = tally(cards), found: Combo[] = []
  const ranks = count.flatMap((c, r) => (c ? [r] : []))
  if (!n) return found
  const low = ranks[0]!, top = ranks.at(-1)!
  const add = (kind: Kind, rank: number, len = 1) => { found.push({ kind, rank, len }) }
  if (n === 2 && low === SMALL && top === BIG) add('rocket', BIG)
  if (ranks.length === 1) add((['single', 'pair', 'triple', 'bomb'] as const)[n - 1]!, top)
  const chain = top <= ACE && top - low === ranks.length - 1
  if (chain && n >= 5 && n === ranks.length) add('straight', top, n)
  if (chain && n >= 6 && ranks.every((r) => count[r] === 2)) add('pairs', top, ranks.length)
  /** 除主体外剩下的牌都成对 */
  const paired = (from: number, to: number) => ranks.every((r) => (r >= from && r <= to) || count[r]! % 2 === 0)
  for (const [kind, each] of [['', 3], ['1', 4], ['2', 5]] as const) {
    const len = n / each
    if (!Number.isInteger(len) || (len === 1 && !kind)) continue
    for (let end = len === 1 ? TWO : ACE; end - len + 1 >= 3; end--) {
      let body = true
      for (let r = end - len + 1; r <= end; r++) body &&= count[r] === 3
      if (body && (kind !== '2' || paired(end - len + 1, end))) add(`${len === 1 ? 'triple' : 'plane'}${kind}` as Kind, end, len)
    }
  }
  if (n === 6 || n === 8) for (let r = TWO; r >= 3; r--) if (count[r] === 4 && (n === 6 || paired(r, r))) add(n === 6 ? 'four2' : 'four22', r)
  return found
}

export function beats(a: Combo, b: Combo): boolean {
  if (a.kind === 'rocket' || b.kind === 'rocket') return a.kind === 'rocket' && b.kind !== 'rocket'
  if (a.kind === 'bomb' && b.kind !== 'bomb') return true
  return a.kind === b.kind && a.len === b.len && a.rank > b.rank
}
/** 按上家的牌来读这手牌：能压过就用那种读法，否则用第一种；凑不成牌型返回 null */
export function read(cards: readonly string[], last: Combo | null): Combo | null {
  const all = readings(cards)
  return (last && all.find((c) => beats(c, last))) || all[0] || null
}

export const KIND_NAME: Record<Kind, string> = {
  single: '单张', pair: '对子', triple: '三张', triple1: '三带一', triple2: '三带二', straight: '顺子', pairs: '连对',
  plane: '飞机', plane1: '飞机带单', plane2: '飞机带对', four2: '四带二', four22: '四带两对', bomb: '炸弹', rocket: '王炸',
}
/** 带点数的叫法，如「对 8」「顺子 5 到 9」 */
export function comboName({ kind, rank, len }: Combo): string {
  const top = rankName(rank), range = `${rankName(rank - len + 1)} 到 ${top}`
  if (kind === 'rocket') return '王炸'
  if (kind === 'single') return rank >= SMALL ? top : `单张 ${top}`
  if (kind === 'pair') return `对 ${top}`
  if (kind === 'plane1' || kind === 'plane2') return `飞机 ${range} 带${kind === 'plane1' ? '单' : '对'}`
  return `${KIND_NAME[kind]} ${len > 1 ? range : top}`
}

/** 一种出法：用掉每个点数几张 */
interface Pattern { combo: Combo; use: number[] }

/** 从 count 里挑 need 份、每份 each 张的带牌，可以重复拿同一个点数 */
function wings(count: number[], need: number, each: number, visit: (picked: number[]) => void) {
  const picked: number[] = []
  const walk = (rank: number) => {
    if (picked.length === need) { visit(picked); return }
    if (rank > BIG) return
    const room = Math.min(need - picked.length, Math.floor(count[rank]! / each))
    for (let k = room; k >= 0; k--) {
      for (let i = 0; i < k; i++) picked.push(rank)
      walk(rank + 1)
      picked.length -= k
    }
  }
  walk(3)
}
/** 某个牌型在 count 里的全部主体，按点数从小到大；floor 是要压过的点数 */
export function bodies(count: number[], kind: Kind, len: number, floor: number): number[] {
  if (kind === 'rocket') return count[SMALL] && count[BIG] ? [BIG] : []
  const need = BODY[kind], top = len > 1 ? ACE : need === 1 ? BIG : TWO, out: number[] = []
  for (let end = Math.max(floor + 1, 2 + len); end <= top; end++) {
    let ok = true
    for (let r = end - len + 1; r <= end && ok; r++) ok = count[r]! >= need
    if (ok) out.push(end)
  }
  return out
}
function expand(count: number[], kind: Kind, len: number, floor: number, out: Pattern[]) {
  for (const rank of bodies(count, kind, len, floor)) {
    const combo: Combo = { kind, rank, len }, use = Array<number>(18).fill(0)
    if (kind === 'rocket') { use[SMALL] = use[BIG] = 1; out.push({ combo, use }); continue }
    const rest = [...count]
    for (let r = rank - len + 1; r <= rank; r++) { use[r] = BODY[kind]; rest[r] = 0 }
    const each = wingOf(kind)
    if (!each) { out.push({ combo, use }); continue }
    wings(rest, wingCount(combo), each, (picked) => { const full = [...use]; for (const r of picked) full[r]! += each; out.push({ combo, use: full }) })
  }
}
/** 能压过 last 的全部出法（按点数区分，不区分花色）：先同牌型从小到大，再炸弹，最后王炸 */
function patterns(count: number[], last: Combo): Pattern[] {
  const same: Pattern[] = [], out: Pattern[] = []
  if (last.kind === 'rocket') return out
  if (last.kind !== 'bomb') expand(count, last.kind, last.len, last.rank, same)
  // 主体一样大时，先给不拆对子、不拆三张、点数小的带法
  const cost = ({ combo, use }: Pattern) => use.reduce((sum, k, r) => (k && !(r <= combo.rank && r > combo.rank - combo.len) ? sum + k * r + (count[r]! - k) * 40 + (r >= TWO ? 60 : 0) : sum), 0)
  // 同样几张牌有两种读法时（4444 5555、333444555666）只留主体大的，和出牌时的判定一致
  const once = new Map<string, Pattern>()
  for (const p of same) once.set(p.use.join(), p)
  out.push(...[...once.values()].map((p) => ({ p, c: cost(p) })).sort((a, b) => a.p.combo.rank - b.p.combo.rank || a.c - b.c).map(({ p }) => p))
  expand(count, 'bomb', 1, last.kind === 'bomb' ? last.rank : 0, out)
  expand(count, 'rocket', 1, 0, out)
  return out
}
/** 把点数方案落到手里具体的牌上：同点数从左往右拿 */
export function pickCards(hand: readonly string[], use: readonly number[]): string[] {
  const left = [...use]
  return sortCards(hand).filter((card) => { const r = rankOf(card); if (!left[r]) return false; left[r]!--; return true })
}
/** 「提示」用：能压过上家的全部方案，从小到大 */
export const follows = (hand: readonly string[], last: Combo): string[][] => patterns(tally(hand), last).map((p) => pickCards(hand, p.use))
/** 出牌时的摆法：主体在前，带的牌在后 */
export function arrange(cards: readonly string[], combo: Combo): string[] {
  const body = (card: string) => rankOf(card) <= combo.rank && rankOf(card) > combo.rank - combo.len
  const list = sortCards(cards)
  return combo.kind === 'rocket' ? list : [...list.filter(body), ...list.filter((c) => !body(c))]
}
