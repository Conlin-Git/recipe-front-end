/**
 * 璀璨宝石 AI。只看自己座位的视图。
 * easy：随机合法动作；normal：买得起就买最值的，否则朝最近的目标攒宝石；
 * hard：对每个动作推演两步，按「分数 + 引擎价值 + 贵族进度 + 场上目标距离」评估，并计入对手下一手的威胁。
 */
import { pick, randInt } from '../core/rng'
import type { Difficulty, Seat } from '../core/types'
import { type Card, cardOf, GOLD, NOBLE_POINTS, nobleOf } from './cards'
import { inShowcase, canClaim, bonusOf, GOAL, HAND_LIMIT, pointsOf, quote, RESERVE_LIMIT, type SplendorAction, type SplendorState, sum, takeCount } from './model'

/** 推演用的精简局面 */
interface Pos {
  remaining: number
  gifts: string[]
  gems: number[]
  bonus: number[]
  points: number
  bought: number
  held: Card[]
  /** 暗保留等占用的保留位（含 held） */
  slots: number
  table: Card[]
  nobles: number[][]
  bank: number[]
}

/** 评估权重：自对弈爬山搜索得到，改动后请重新跑胜率对比 */
const W = {
  point: 5.18, pointLate: 4.17, bonus: 2.09, demand: 0.24, sated: 0.52, owned: 1.41, ownedDecay: 0.1, fade: 0.79,
  noble: 7.78, nobleDecay: 0.82, heldDecay: 0.7, tableDecay: 0.69, second: 0.47, third: 0.23,
  gem: 0.41, gold: 0.62, slot: 0.32, reserve: 1.24, waste: 0.63,
  rate: 2.34, same: 0.77, blocked: 1.06, heavy: 2, follow: 0.68, threat: 0.84,
}

const TRIPLES: number[][] = []
for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) for (let c = b + 1; c < 5; c++) TRIPLES.push([a, b, c])

function takes(bank: number[]): number[][] {
  const open = [0, 1, 2, 3, 4].filter((c) => bank[c]! > 0)
  const need = takeCount(bank)
  const singles = need === 3 ? TRIPLES.filter((t) => t.every((c) => bank[c]! > 0)) : need ? [open] : []
  return [...singles, ...open.filter((c) => bank[c]! >= 4).map((c) => [c, c])]
}

export function legalMoves(s: SplendorState, seat: Seat): SplendorAction[] {
  const p = s.players[seat]!
  const bonus = bonusOf(p)
  const table = s.table.flat().filter((id): id is string => !!id)
  const held = p.reserved.flatMap((r) => (r.id ? [r.id] : []))
  const moves: SplendorAction[] = [...table, ...held].filter((id) => quote(p.gems, bonus, cardOf(id)).ok).map((card) => ({ type: 'buy', card }))
  for (const colors of takes(s.bank)) moves.push({ type: 'take', colors })
  if (p.reserved.length < RESERVE_LIMIT) {
    for (const card of table) moves.push({ type: 'reserve', card })
    s.left.forEach((n, level) => { if (n) moves.push({ type: 'reserve', level }) })
  }
  return moves.length ? moves : [{ type: 'pass' }]
}

const posOf = (s: SplendorState, seat: Seat): Pos => {
  const p = s.players[seat]!
  return {
    remaining: (p.commission ?? 0) - (p.selfBought ?? 0), gifts: s.table.flat().filter((id): id is string => !!id && inShowcase(s, id)),
    gems: p.gems, bonus: bonusOf(p), points: pointsOf(p), bought: p.cards.length,
    held: p.reserved.flatMap((r) => (r.id ? [cardOf(r.id)] : [])), slots: p.reserved.length,
    table: s.table.flat().flatMap((id) => (id ? [cardOf(id)] : [])), nobles: s.nobles.map((id) => nobleOf(id).cost), bank: s.bank,
  }
}

/** 还要几个回合才买得起。只算自己拿筹码的速度：每回合最多三颗，同一颜色最多两颗。 */
function turnsTo(pos: Pos, card: Card): number {
  let total = 0, worst = 0, blocked = 0
  for (let c = 0; c < 5; c++) {
    const short = Math.max(0, card.cost[c]! - pos.bonus[c]! - pos.gems[c]!)
    total += short
    if (short > worst) worst = short
    if (short > pos.bank[c]!) blocked += short - pos.bank[c]!
  }
  const gold = pos.gems[GOLD]!
  total -= gold
  if (total <= 0) return 0
  worst = Math.max(1, worst - gold)
  // 折扣后仍要超过 10 颗筹码才付得起的牌暂时买不了
  const need = card.cost.reduce((n, v, c) => n + Math.max(0, v - pos.bonus[c]!), 0)
  return Math.max(total / W.rate, worst * W.same) + Math.max(0, blocked - gold) * W.blocked + Math.max(0, need - 9) * W.heavy
}

/** 每种颜色的折扣在当前牌面上能省多少，外加贵族需求 */
function demand(pos: Pos, late: number): number[] {
  const out = [0, 0, 0, 0, 0]
  for (const card of [...pos.table, ...pos.held]) {
    const weight = card.points ? 0.5 + card.points * 0.16 : 0.32 * (1 - late)
    for (let c = 0; c < 5; c++) if (card.cost[c]! > pos.bonus[c]!) out[c]! += weight
  }
  for (const noble of pos.nobles) {
    const missing = noble.reduce((n, v, c) => n + Math.max(0, v - pos.bonus[c]!), 0)
    for (let c = 0; c < 5; c++) if (noble[c]! > pos.bonus[c]!) out[c]! += 5 / (missing + 1)
  }
  return out
}

function valueOf(pos: Pos, late: number): number {
  const want = demand(pos, late)
  const engine = 1 - late * W.fade
  const point = W.point + late * W.pointLate
  let v = pos.points * point
  for (let c = 0; c < 5; c++) for (let i = 0; i < pos.bonus[c]!; i++) v += (W.owned / (1 + i * W.ownedDecay)) * engine
  for (const noble of pos.nobles) {
    const missing = noble.reduce((n, x, c) => n + Math.max(0, x - pos.bonus[c]!), 0)
    v += missing ? W.noble * W.nobleDecay ** missing : NOBLE_POINTS * point
  }
  // 最值得追的三张牌，越近越值钱
  let first = 0, second = 0, third = 0
  const consider = (card: Card, decay: number) => {
    const bonus = ((W.bonus + want[card.color]! * W.demand) * engine) / (1 + pos.bonus[card.color]! * W.sated)
    const worth = (card.points * point + bonus) * decay ** (turnsTo(pos, card) + 1)
    if (worth > first) { third = second; second = first; first = worth } else if (worth > second) { third = second; second = worth } else if (worth > third) third = worth
  }
  for (const card of pos.table) consider(card, W.tableDecay)
  for (const card of pos.held) consider(card, W.heldDecay)
  v += first + second * W.second + third * W.third
  for (let c = 0; c < 5; c++) v += Math.min(3, pos.gems[c]!) * W.gem
  v += pos.gems[GOLD]! * W.gold - Math.max(0, pos.slots - 1) * W.slot
  if (pos.points >= GOAL) v += 60 - pos.bought * 0.2
  return v
}

/** 放回 extra 个筹码的全部方案 */
function discards(gems: readonly number[], extra: number): number[][] {
  const out: number[][] = []
  const walk = (i: number, left: number, acc: number[]) => {
    if (i === 6) { if (!left) out.push(acc); return }
    for (let k = Math.min(left, gems[i]!); k >= 0; k--) walk(i + 1, left - k, [...acc, k])
  }
  walk(0, extra, [])
  return out
}
function trim(pos: Pos, late: number): Pos {
  const extra = sum(pos.gems) - HAND_LIMIT
  if (extra <= 0) return pos
  let best = pos, score = -Infinity
  for (const d of discards(pos.gems, extra)) {
    const next = { ...pos, gems: pos.gems.map((g, i) => g - d[i]!) }
    const v = valueOf(next, late)
    if (v > score) { score = v; best = next }
  }
  return best
}

function step(pos: Pos, action: SplendorAction): Pos {
  if (action.type === 'take') {
    const gems = [...pos.gems], bank = [...pos.bank]
    for (const c of action.colors) { gems[c]!++; bank[c]!-- }
    return { ...pos, gems, bank }
  }
  if (action.type === 'reserve') {
    const gold = pos.bank[GOLD]! > 0 ? 1 : 0
    const gems = [...pos.gems], bank = [...pos.bank]
    gems[GOLD]! += gold; bank[GOLD]! -= gold
    if (!('card' in action)) return { ...pos, gems, bank, slots: pos.slots + 1 }
    const card = cardOf(action.card)
    return { ...pos, gems, bank, slots: pos.slots + 1, held: [...pos.held, card], table: pos.table.filter((c) => c !== card) }
  }
  if (action.type !== 'buy') return pos
  const card = cardOf(action.card)
  const { pay } = quote(pos.gems, pos.bonus, card)
  const bonus = [...pos.bonus]
  bonus[card.color]!++
  const own = pos.held.includes(card)
  const gems = pos.gems.map((g, i) => g - pay[i]!), bank = pos.bank.map((g, i) => g + pay[i]!)
  if (!own && pos.gifts.includes(card.id) && bank[card.color]) { gems[card.color]!++; bank[card.color]!-- }
  const guest = pos.nobles.find((n) => n.every((v, c) => bonus[c]! >= v))
  return {
    ...pos, bonus, bought: pos.bought + 1,
    gems, bank, remaining: pos.remaining - Number(own),
    points: pos.points + Number(own && pos.remaining === 1) + card.points + (guest ? NOBLE_POINTS : 0),
    nobles: guest ? pos.nobles.filter((n) => n !== guest) : pos.nobles,
    held: own ? pos.held.filter((c) => c !== card) : pos.held, slots: own ? pos.slots - 1 : pos.slots,
    table: own ? pos.table : pos.table.filter((c) => c !== card),
  }
}
function movesOf(pos: Pos): SplendorAction[] {
  const buys: SplendorAction[] = [...pos.table, ...pos.held].filter((c) => quote(pos.gems, pos.bonus, c).ok).map((c) => ({ type: 'buy', card: c.id }))
  return [...buys, ...takes(pos.bank).map((colors): SplendorAction => ({ type: 'take', colors }))]
}

/** 对手下一手就能买走这张牌的威胁值：能直接获胜的最高 */
function threats(s: SplendorState, seat: Seat, late: number): Map<string, number> {
  const out = new Map<string, number>()
  s.players.forEach((_, foe) => {
    if (foe === seat) return
    const pos = posOf(s, foe)
    for (const card of pos.table) {
      if (!quote(pos.gems, pos.bonus, card).ok) continue
      const after = step(pos, { type: 'buy', card: card.id })
      const gain = after.points - pos.points
      const danger = after.points >= GOAL ? 26 : gain * (0.5 + late) + (gain >= 3 ? 1 : 0)
      out.set(card.id, Math.max(out.get(card.id) ?? 0, danger))
    }
  })
  return out
}

function hardMove(s: SplendorState, seat: Seat): SplendorAction {
  const root = posOf(s, seat)
  const best = Math.max(...s.players.map(pointsOf))
  const late = Math.min(1, best / GOAL)
  const danger = threats(s, seat, late)
  const last = s.final && (seat + 1) % s.players.length === s.start
  const scored = legalMoves(s, seat).map((action) => {
    const raw = step(root, action)
    const pos = trim(raw, late)
    let v = valueOf(pos, late)
    const card = 'card' in action ? action.card : null
    if (card) v += (danger.get(card) ?? 0) * W.threat
    v -= (sum(raw.gems) - sum(pos.gems)) * W.waste
    if (action.type === 'reserve') v -= W.reserve
    // 最后一手只看能不能反超
    if (s.final) v += pos.points * 20 + (last && pos.points > best ? 100 : 0)
    return { action, pos, v }
  }).sort((a, b) => b.v - a.v)
  if (s.final) return scored[0]!.action
  // 第二步：假设场面不变，看这一手之后自己最好的后续
  let answer = scored[0]!.action, top = -Infinity
  for (const { action, pos, v } of scored.slice(0, 14)) {
    let follow = -Infinity
    for (const next of movesOf(pos)) follow = Math.max(follow, valueOf(trim(step(pos, next), late), late))
    const total = v * (1 - W.follow) + (follow === -Infinity ? v : follow) * W.follow
    if (total > top) { top = total; answer = action }
  }
  return answer
}

/** 贪心：买最值的；买不起就挑一张最近的目标攒宝石。 */
function normalMove(s: SplendorState, seat: Seat, rng: () => number): SplendorAction {
  const pos = posOf(s, seat)
  const all = [...pos.table, ...pos.held]
  const buys = all.filter((c) => quote(pos.gems, pos.bonus, c).ok)
  const worth = (c: Card) => c.points * 3 + 2 - sum(c.cost) * 0.12 + (pos.held.includes(c) && pos.remaining === 1 ? 3 : canClaim(s, seat, c.id) ? 0.5 : 0)
  if (buys.length) return { type: 'buy', card: buys.sort((a, b) => worth(b) - worth(a))[0]!.id }
  const target = all.sort((a, b) => turnsTo(pos, a) - a.points * 0.5 - (turnsTo(pos, b) - b.points * 0.5))[0]
  const options = takes(s.bank)
  if (!target || !options.length) return pick(rng, legalMoves(s, seat))
  const useful = (colors: number[]) => {
    const gems = [...pos.gems]
    let n = 0
    for (const c of colors) { if (gems[c]! + pos.bonus[c]! < target.cost[c]!) n++; gems[c]!++ }
    return n
  }
  const best = options.map((colors) => ({ colors, n: useful(colors) + colors.length * 0.1 + rng() * 0.05 })).sort((a, b) => b.n - a.n)[0]!
  // 银行缺关键颜色时，保留目标换一颗黄金
  if (best.n < 1 && pos.slots < RESERVE_LIMIT && s.bank[GOLD] && !pos.held.includes(target)) return { type: 'reserve', card: target.id }
  return { type: 'take', colors: best.colors }
}

export function decide(s: SplendorState, seat: Seat, difficulty: Difficulty, rng: () => number): SplendorAction {
  const p = s.players[seat]!
  if (s.phase === 'noble') return { type: 'noble', id: pick(rng, s.choice) }
  if (s.phase === 'discard') {
    const plans = discards(p.gems, sum(p.gems) - HAND_LIMIT)
    if (difficulty === 'easy') return { type: 'discard', gems: plans[randInt(rng, plans.length)]! }
    const pos = posOf(s, seat)
    const late = Math.min(1, Math.max(...s.players.map(pointsOf)) / GOAL)
    const score = (d: number[]) => valueOf({ ...pos, gems: pos.gems.map((g, i) => g - d[i]!) }, late)
    return { type: 'discard', gems: plans.map((d) => ({ d, v: score(d) })).sort((a, b) => b.v - a.v)[0]!.d }
  }
  if (difficulty === 'hard') return hardMove(s, seat)
  if (difficulty === 'normal') return normalMove(s, seat, rng)
  // 随机：先随机选一类动作，再随机选具体一手，避免保留动作数量多而占满
  const moves = legalMoves(s, seat)
  const kinds = [...new Set(moves.map((m) => m.type))]
  const kind = kinds.includes('buy') && rng() < 0.6 ? 'buy' : pick(rng, kinds)
  return pick(rng, moves.filter((m) => m.type === kind))
}
