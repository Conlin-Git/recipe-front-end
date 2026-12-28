import { flow, joker, push, selfRule, type Options } from './settings'

/** 0–8 万，9–17 筒，18–26 条，27–33 东南西北中发白。牌面相同的四枚可互换。 */
export const suits = ['万', '筒', '条']
export const winds = ['东', '南', '西', '北']
export const suit = (t: number) => Math.floor(t / 9)
export const nameOf = (t: number) => t < 0 ? '暗牌' : t < 27 ? (t % 9 + 1) + suits[suit(t)]! : '东南西北中发白'[t - 27]!
export const sortHand = (hand: number[]) => hand.sort((a, b) => a - b)
export const seats = [0, 1, 2, 3]

export interface Meld { kind: 'chi' | 'pong' | 'kong' | 'hidden' | 'added'; tiles: number[] }
export interface Win { tags: string[]; fan: number; scale?: number; points: number; tile: number; from: number }
export interface Player {
  hand: number[]
  received: number[]
  melds: Meld[]
  river: number[]
  lack: number | null
  win: Win | null
  wins: number
  usedWallLight?: boolean
  usedCrossSuit?: boolean
  passed: number
  cover: number | null
  score: number
}
export type Reply = { type: 'hu' } | { type: 'pass' } | { type: 'pong' } | { type: 'kong' } | { type: 'chi'; start: number }
export type Action = Reply | { type: 'exchange'; tiles: number[] } | { type: 'lack'; suit: number }
  | { type: 'discard'; tile: number } | { type: 'quad'; tile: number }
export interface State {
  options: Options
  players: Player[]
  wall: number[]
  phase: 'exchange' | 'lack' | 'play' | 'reply' | 'end'
  pending: number[]
  swaps: (number[] | null)[]
  direction: number
  turn: number
  drawn: number | null
  kong: { bill: number; from: number | null } | null
  draws: number[]
  indicator: number | null
  horses: number[]
  wonTiles: number[]
  last: { seat: number; tile: number; rob: boolean } | null
  replies: (Reply | null)[]
  bills: { label: string; values: number[]; kongOwner: number | null }[]
  note: string
}

export function counts(tiles: number[]) {
  const c: number[] = Array(34).fill(0)
  for (const t of tiles) c[t]!++
  return c
}

// 从最小的实牌拆面子。赖子既能补后面的空位，也能补 8、9 前面的 7。
// 把当前实牌留给下一组有时才有解，所以顺子中每个位置都要尝试用赖子替代。
function groups(c: number[], wild: number, mode: 'any' | 'sequences' | 'triples' | 'ends'): boolean {
  const i = c.findIndex(n => n > 0)
  if (i < 0) return wild % 3 === 0
  if (mode !== 'sequences' && (mode !== 'ends' || terminals.includes(i))) {
    const take = Math.min(3, c[i]!)
    if (take + wild >= 3) {
      c[i]! -= take
      const ok = groups(c, wild + take - 3, mode)
      c[i]! += take
      if (ok) return true
    }
  }
  if (mode === 'triples' || i >= 27) return false
  for (let start = i - Math.min(wild, 2); start <= i; start++) {
    if (mode === 'ends' && ![0, 6].includes(start % 9)) continue
    if (suit(start) !== suit(i) || start % 9 > 6) continue
    const other = [start, start + 1, start + 2].filter(t => t !== i)
    for (let mask = 0; mask < (wild ? 4 : 1); mask++) {
      const take = other.filter((_, j) => !(mask & (1 << j)))
      if (take.length + wild < 2 || take.some(t => !c[t])) continue
      c[i]!--
      for (const t of take) c[t]!--
      const ok = groups(c, wild + take.length - 2, mode)
      for (const t of take) c[t]!++
      c[i]!++
      if (ok) return true
    }
  }
  return false
}

function standard(c: number[], wild: number, mode: Parameters<typeof groups>[2]) {
  if (wild >= 2 && groups(c, wild - 2, mode)) return true
  for (let i = 0; i < c.length; i++) {
    if (mode === 'ends' && !terminals.includes(i)) continue
    for (let take = Math.min(2, c[i]!); take >= 1 && take + wild >= 2; take--) {
      c[i]! -= take
      const ok = groups(c, wild + take - 2, mode)
      c[i]! += take
      if (ok) return true
    }
  }
  return false
}

const terminals = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33]
export type Pattern = Pick<Win, 'tags' | 'fan' | 'scale' | 'points'>
export const scoreText = (r: Pattern) => r.scale === undefined ? r.fan + '番' : r.scale + '倍'
export const remaining = (s: State) => s.wall.length - (s.options.region === 'guangdong' && s.options.reserve ? s.options.horses : 0)

/** 自摸时手里已有第十四张，接炮、查叫时另给一张。 */
export function pattern(p: Player, o: Options, extra?: number, seat = 0, discard = extra !== undefined): Pattern | null {
  const hand = extra === undefined ? p.hand : [...p.hand, extra]
  const sc = o.region === 'sichuan'
  if (hand.length !== 14 - 3 * p.melds.length || hand.some(t => t < 0 || t >= (sc ? 27 : 34))) return null
  const all = [...hand, ...p.melds.flatMap(m => m.tiles)]
  const natural = all.filter(t => !joker(o, t))
  const colors = new Set(natural.map(suit))
  if (sc && (colors.size > 2 || (o.ding && (p.lack === null || colors.has(p.lack))))) return null
  if (extra !== undefined && all.filter(t => t === extra).length > 4) return null
  const c = counts(hand), wild = c[o.jokerTile] ?? 0
  if (wild) c[o.jokerTile] = 0
  const seven = (sc || o.seven) && hand.length === 14 && c.filter(n => n % 2).length <= wild
  const orphans = !sc && o.style !== 'short' && o.orphans && hand.length === 14 && terminals.filter(t => !c[t]).length <= wild
    && terminals.reduce((n, t) => n + c[t]!, 0) + wild === 14
  const four = !sc && o.four && wild === 4
  const pong = p.melds.every(m => m.kind !== 'chi') && standard(c, wild, 'triples')
  const runs = !sc && p.melds.every(m => m.kind === 'chi') && standard(c, wild, 'sequences')
  const regular = pong || runs || standard(c, wild, 'any')
  if (!regular && !seven && !orphans && !four) return null
  const tags: string[] = []
  let total = 0
  function add(label: string, n: number) { tags.push(label); total += n }
  const best = !sc && o.gdScoring === 'best'
  let base = 0
  function shape(label: string, fan: number, multiple: number) {
    if (!best) add(label, fan)
    else if (multiple > base) {
      base = multiple
      tags[0] = label
    }
  }
  const n = counts(natural), roots = n.filter(v => v === 4).length
  const pure = colors.size === 1 && !colors.has(3)
  const mixed = colors.size === 2 && colors.has(3)
  if (orphans) shape('十三幺', 6, 10)
  else if (four && !regular && !seven) shape('四鬼', 1, 2)
  else if (sc) {
    const jiang = all.every(t => [1, 4, 7].includes(t % 9))
    if (seven) {
      const dragon = o.dragon ? roots : 0
      add((o.ends && jiang ? '将' : '') + (['七对', '龙七对', '双龙七对', '三龙七对'][dragon]), 2 + dragon + (o.ends && jiang ? 1 : 0))
    } else {
      if (pong) add('碰碰胡', 1)
      if (o.gold && p.melds.length === 4) add('金钩钓', 1)
      if (o.roots && roots) add('根×' + roots, roots)
      if (o.ends && jiang && pong) add('将对', 2)
      if (o.ends && p.melds.every(m => terminals.includes(m.tiles[0]!)) && standard(c, 0, 'ends')) add('带幺九', 2)
    }
    if (pure) add('清一色', 2)
    if (o.middle && all.every(t => !terminals.includes(t))) add('中张', 1)
  } else {
    const d = n.slice(31), w = n.slice(27, 31)
    const dragons = d.filter(v => v >= 3).length, winds = w.filter(v => v >= 3).length
    const terminalsOnly = natural.every(t => terminals.includes(t))
    if (seven) shape(roots ? '豪华七对×' + roots : '七对', 2 + roots, roots ? 4 : 2)
    else if (pong) shape('碰碰胡', 2, 2)
    else if (runs && !best) add('平胡', 1)
    if (best && pure && (seven || pong)) shape(seven ? '清七对' : '清碰', 0, 6)
    if (best && mixed && pong) shape('混碰', 0, 4)
    if (colors.size === 1 && colors.has(3)) shape('字一色', 6, 8)
    else if (terminalsOnly && (!best || pong)) shape(colors.has(3) ? '混幺九' : '清幺九', colors.has(3) ? 4 : 6, colors.has(3) ? 6 : 8)
    else if (pure) {
      const gates = hand.length === 14 && !wild && n.slice(suit(hand[0]!) * 9, suit(hand[0]!) * 9 + 9)
        .every((v, i) => v >= (i === 0 || i === 8 ? 3 : 1))
      shape(gates ? '九莲宝灯' : '清一色', gates ? 6 : 4, gates ? 10 : 4)
    } else if (mixed) shape('混一色', 2, 2)
    // 七对里四张相同的字牌是两对，没有刻子：三元、四喜、门风、圈风都不算
    if (!seven) {
      if (dragons === 3) shape('大三元', 6, 8)
      else if (dragons === 2 && d.includes(2)) shape('小三元', 5, 6)
      else if (!best && o.honor && dragons) add('三元刻×' + dragons, dragons)
      if (winds === 4) shape('大四喜', 6, 10)
      else if (winds === 3 && w.includes(2)) shape('小四喜', 5, 6)
      else if (!best && o.honor) {
        if (w[seat]! >= 3) add('门风', 1)
        if (w[0]! >= 3) add('圈风', 1)
      }
    }
    if (!tags.length) {
      if (o.chicken === 'no' || (discard && o.chicken === 'self')) return null
      shape('鸡胡', 0, 1)
    }
  }
  if (o.concealed && p.melds.every(m => m.kind === 'hidden')) add('门清', 1)
  if (o.jokerTile >= 0) {
    if (o.hardWin && !wild) add('无鬼', 1)
    const flown = p.river.filter(t => joker(o, t)).length
    if (o.fly && flown) add('飞鬼×' + flown, flown)
  }
  if (!tags.length) tags.push('平胡')
  const fan = Math.min(total, o.cap), scale = best ? Math.min((base || 1) * 2 ** fan, 2 ** o.cap) : undefined
  const own: Pattern = { tags, fan, ...(scale === undefined ? {} : { scale }), points: o.multiplier * (scale ?? 2 ** fan) }
  // 赖子多时同一手牌也能拆成四组一对，两种算法取大的
  const other = !sc && seven && regular ? pattern(p, { ...o, seven: false }, extra, seat, discard) : null
  return other && other.points > own.points ? other : own
}

export function mustDiscard(p: Player) {
  return p.lack !== null && p.hand.some(t => suit(t) === p.lack)
}
export function discardable(s: State, p: Player, t: number) {
  if (p.win && flow(s.options)) return t === s.drawn
  return p.hand.includes(t) && (!mustDiscard(p) || suit(t) === p.lack)
}
export function quads(s: State, p: Player) {
  if (p.win || !remaining(s) || s.drawn === null || mustDiscard(p)) return []
  const c = counts(p.hand)
  return [...new Set(p.hand)].filter(t => !joker(s.options, t) && (c[t] === 4 || p.melds.some(m => m.kind === 'pong' && m.tiles[0] === t)))
}

export const wallLit = (o: Options, left: number) => !!o.xWallLight && left >= 0 && left < o.xWallLight
/** 胡型校验通过后才计算。left 指摸后实际可摸的张数，试算不会消耗次数。 */
export function bonusTags(p: Player, o: Options, tile: number, self: boolean, left: number) {
  const tags: string[] = []
  if (self && !p.usedWallLight && wallLit(o, left)) tags.push('尾灯')
  if (o.xCrossSuit && !p.usedCrossSuit && p.win && suit(p.win.tile) !== suit(tile)) tags.push('换门连胡')
  return tags
}

/** 统一计算自摸、接炮和抢杠，包括过手胡对比所需的实际分值。 */
export function winning(s: State, i: number, self = false): Pattern | null {
  const p = s.players[i]!, o = s.options, last = s.last
  if (self && s.drawn === null) return null
  if (!self) {
    if (!last || joker(o, last.tile)) return null
    if (last.rob) {
      if (!o.rob) return null
    } else if (o.receive === 'self' || (o.receive === 'auto' && push(o))
      || (o.receive === 'clean' && p.hand.includes(o.jokerTile))) return null
  }
  const r = pattern(p, o, self ? undefined : last!.tile, i)
  if (!r) return null
  function bonus(label: string, n = 1) {
    r!.tags.push(label)
    r!.fan = Math.min(o.cap, r!.fan + n)
    if (r!.scale !== undefined) r!.scale = Math.min(2 ** o.cap, r!.scale * 2 ** n)
  }
  const asDiscard = self && s.kong?.from != null && o.flower === 'one'
  if (!self && last!.rob) bonus('抢杠胡')
  else if (s.kong) bonus(self ? '杠上开花' : '杠上炮')
  if (!remaining(s) && o.sea) bonus(self ? '海底捞月' : '海底炮')
  if (self && o.heaven && s.draws[i] === 1 && !p.river.length && s.players.every(a => !a.melds.length)) bonus(i ? '地胡' : '天胡', o.cap)
  if (self && !asDiscard && selfRule(o) === 'fan') bonus('自摸')
  for (const tag of bonusTags(p, o, self ? s.drawn! : last!.tile, self, remaining(s))) bonus(tag)
  r.points = o.multiplier * ((r.scale ?? 2 ** r.fan) + Number(self && !asDiscard && selfRule(o) === 'base'))
  if (!self && p.passed && (o.pass === 'turn' || (o.pass === 'higher' && r.points <= p.passed))) return null
  return r
}

export function choices(s: State, i: number): Reply[] {
  const out: Reply[] = []
  const p = s.players[i]!, l = s.last!, t = l.tile
  if (joker(s.options, t) || i === l.seat || (p.win && !flow(s.options)) || p.lack === suit(t) || mustDiscard(p)) return out
  if (winning(s, i)) out.push({ type: 'hu' })
  if (l.rob || p.win || !remaining(s)) return out
  const c = counts(p.hand)
  if (c[t] === 3) out.push({ type: 'kong' })
  if (c[t]! >= 2) out.push({ type: 'pong' })
  if (s.options.region === 'guangdong' && !push(s.options) && s.options.chow && i === (l.seat + 1) % 4 && t < 27) {
    for (let start = t - 2; start <= t; start++) {
      if ([start, start + 1, start + 2].every(n => suit(n) === suit(t) && !joker(s.options, n) && (n === t || c[n]))) out.push({ type: 'chi', start })
    }
  }
  return out
}
