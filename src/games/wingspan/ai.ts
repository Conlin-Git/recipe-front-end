/**
 * AI：给局面估一个「预计终局得分」，挑让它最高的动作。
 * - 估值 = 已到手的分 + 引擎在剩余回合里的预期产出 + 手牌和食物的潜力 + 轮次目标、奖励卡的预期。
 *   越早，棕色技能、食物和手牌越值钱；越晚，只剩蛋、垫卡和卡面分。
 * - 普通：只看一步。大师：对最好的几个行动，把自己后面几个回合各推演若干遍再比较。
 * - 看不到的牌（牌堆、别人的手牌）只按「没见过的牌」随机补上，不偷看。
 */
import { rngFrom, shuffle } from '../core/rng'
import type { Difficulty, GameEvent, Seat } from '../core/types'
import { ANY, birdOf, BONUSES, COLS, EGG_COST, GOAL_POINTS, GOALS, KINDS, ROUNDS, TIERS, TRAY, TURNS, type Bird, type Op } from './data'
import {
  apply, atOf, bonusCount, cheapest, clone, eggsOf, facesOf, fits, goalCount, goalPoints, lacking, offers, perchAt, perches, pickEggs, playProblem, roomOf, sameFaces, slotOf, sum, usable,
  type Opening, type Perch, type Side, type WingAction, type WingState,
} from './rules'

type Rng = () => number
interface Mood {
  /** 引擎产出打几折：轻松档看不出连锁的价值 */
  engine: number
  /** 轮次目标、奖励卡打几折 */
  aims: number
  /** 判断误差 */
  noise: number
}
const MOODS: Record<Difficulty, Mood> = { easy: { engine: 0.25, aims: 0, noise: 3.2 }, normal: { engine: 0.4, aims: 0.7, noise: 0.8 }, hard: { engine: 0.4, aims: 1, noise: 0 } }

/** 我还能行动几次（不含正在进行的这次） */
const turnsLeft = (s: WingState, side: Side) => side.left + sum(TURNS.slice(s.round + 1))
/** 剩 T 次行动时，每种资源值多少分 */
const foodWorth = (T: number) => (T <= 0 ? 0.02 : Math.min(0.95, 0.3 + T * 0.07))
const cardWorth = (T: number) => (T <= 1 ? 0.02 : Math.min(0.85, 0.12 + T * 0.055))
/** 剩 T 次行动里，预计把森林、草原、湿地各激活几次；其余用来打鸟 */
const PLANS = Array.from({ length: 27 }, (_, T) => {
  const plan = [0, 0, 0]
  for (let t = 1; t <= T; t++) {
    // t 是「还剩 t 次」的那个时刻：越靠近终局越偏向下蛋
    const late = Math.max(0, 1 - (t - 1) / 9)
    plan[0]! += 0.24 * (1 - late)
    plan[1]! += 0.22 + 0.42 * late
    plan[2]! += 0.2 * (1 - late)
  }
  return plan
})

/** 棕色技能激活一次大约值几分 */
function opWorth(op: Op, T: number, side: Side, p: Perch | null, players: number): number {
  const food = foodWorth(T), card = cardWorth(T), hand = side.hand.length
  switch (op.do) {
    case 'gain': return op.foods.length * food
    case 'pick': return food * 1.1
    case 'die': return op.stash ? 0.62 : op.only ? food * 0.75 : op.n * food * 1.1
    case 'sweep': return 1.6 * food
    case 'egg': return Math.min(op.n, p ? roomOf(p) + 0.4 : op.n) * 0.85
    case 'eggs': return op.n * (op.nest ? 0.85 : 0.95)
    case 'brood': return 1 + perches(side).filter((x) => roomOf(x) > 0 && fits(birdOf(x.card), op.nest)).length
    case 'draw': return op.n * card * (op.deck ? 1 : 1.1)
    case 'sift': return card * 1.3
    case 'tuck': return hand || T > 2 ? 1 - card * 0.6 + (op.then === 'draw' ? card : op.then === 'egg' ? 0.85 : food) : 0
    case 'flock': return op.pay === null ? op.n : op.n - food * 0.9
    case 'store': return op.pay === null ? op.n : op.n - food * 0.9
    case 'cast': return op.n * (op.food < 2 ? 2 / 6 : 1 / 6)
    case 'hunt': return op.span >= 100 ? 0.68 : op.span >= 75 ? 0.56 : op.span >= 60 ? 0.52 : 0.36
    // 别人也得好处，人越多越亏
    case 'share': return (op.what === 'food' ? food : card) * (2 - 0.3 * (players - 1))
    case 'trade': return Math.max(0, op.n * (op.get === 'dice' ? food : card) - 0.95) + 0.1
    case 'echo': return 0.9
    case 'bonus': return 4
    case 'again': return 2.2
  }
}
/** 粉色技能：剩下的每一轮大约触发一次 */
const pinkWorth = (b: Bird, T: number, s: WingState, side: Side, p: Perch | null) => {
  const chances = ROUNDS - s.round - (p?.used ? 1 : 0)
  return opWorth(b.op, T, side, p, s.sides.length) * chances * ({ forage: 0.95, lay: 0.95, draw: 0.9, play: 0.95, tuck: 0.6 })[b.when!]
}

interface Gauge { s: WingState; seat: Seat; mood: Mood; rivals: number[][] | null }
/** 手牌里打得出的鸟的潜力：现在缺多少食物、能带来多少产出 */
function handWorth(g: Gauge, side: Side, T: number, plan: number[]): number {
  if (T <= 0) return 0
  const worth: number[] = []
  for (const card of side.hand) if (card) {
    const b = birdOf(card)
    let best = 0
    for (const row of b.homes) {
      const n = side.rows[row]!.length
      if (n >= COLS) continue
      const v = birdWorth(g, side, b, row, T - 1, plan) - EGG_COST[n]! * 0.9 - lacking(b.cost, side.food) * 1.1 - b.cost.length * 0.35
      if (v > best) best = v
    }
    worth.push(best)
  }
  worth.sort((a, b) => b - a)
  // 一次行动大约值 2.6 分：只有超出的部分才是手牌带来的；后面的牌要等更久才轮得到
  const limit = Math.max(1, T * 0.42)
  let v = 0
  worth.forEach((x, i) => { if (i < limit) v += Math.max(0, x - 2.6) * 0.8 * 0.86 ** i; v += Math.max(0, cardWorth(T) * 0.32) })
  return v
}
/** 一只还没打出的鸟，打到 row 后总共能带来多少分 */
function birdWorth(g: Gauge, side: Side, b: Bird, row: number, T: number, plan: number[]): number {
  let v = b.points
  if (b.tint === 'brown') v += opWorth(b.op, T, side, null, g.s.sides.length) * plan[row]! * g.mood.engine
  else if (b.tint === 'pink') v += pinkWorth(b, T, g.s, side, null) * g.mood.engine
  else v += opWorth(b.op, T, side, null, g.s.sides.length) * 0.9
  // 那一排的基础产出升档
  const n = side.rows[row]!.length, tier = TIERS[row]!, up = tier[Math.min(n + 1, 4)]! - tier[Math.min(n, 4)]!
  v += (up + 0.35) * plan[row]! * [foodWorth(T), 0.95, cardWorth(T)][row]! * g.mood.engine
  return v
}
function aimWorth(g: Gauge, side: Side, T: number): number {
  const { s, seat, mood } = g
  if (!mood.aims) return 0
  let v = 0
  for (let r = s.round; r < ROUNDS; r++) {
    if (side.goals.length > r) continue
    const goal = GOALS[s.goals[r]!]!.goal, mine = goalCount(side, goal), others = s.sides.filter((_, i) => i !== seat).map((p) => goalCount(p, goal))
    // 越近的轮次越要当真；远的只按数量给一点方向感
    const near = r === s.round ? 1 - Math.min(0.55, side.left * 0.07) : 0.28
    const now = s.sides.length > 1 ? goalPoints(r, [mine, ...others], s.options.goals)[0]! : 0
    v += now * near + Math.min(mine, 5) * GOAL_POINTS[r]![0]! * 0.09
  }
  for (const id of [...side.bonus]) if (id > 0) {
    const b = BONUSES[id - 1]!, n = bonusCount(side, id)
    v += b.bonus.kind === 'hand' ? n * (T <= 3 ? 1 : 0.3) : n * b.each
  }
  return v * mood.aims
}
/** 预计终局得分 */
function evaluate(g: Gauge): number {
  const { s, seat, mood } = g, side = s.sides[seat]!, T = s.phase === 'over' ? 0 : turnsLeft(s, side), plan = PLANS[Math.min(26, T)]!
  let v = sum(side.goals)
  let slack = 0
  side.rows.forEach((r, row) => {
    let brown = 0
    for (const p of r) {
      const b = birdOf(p.card)
      v += b.points + p.eggs + p.stored + p.tucked
      slack += roomOf(p)
      if (T <= 0) continue
      if (b.tint === 'brown') brown += opWorth(b.op, T, side, p, s.sides.length)
      else if (b.tint === 'pink') v += pinkWorth(b, T, s, side, p) * mood.engine
    }
    if (T > 0) v += plan[row]! * (brown * mood.engine + TIERS[row]![Math.min(r.length, 4)]! * [foodWorth(T), 0.95, cardWorth(T)][row]!)
  })
  // 蛋没处放时，下蛋那部分预期要打折
  if (T > 0) v -= Math.max(0, plan[1]! * 2.4 - slack) * 0.55
  if (T > 0) {
    // 食物：前几个最有用，囤太多没意义；种类齐全更灵活
    const total = sum(side.food), kinds = side.food.filter(Boolean).length
    v += foodWorth(T) * (Math.min(total, 5) + Math.max(0, total - 5) * 0.4 + kinds * 0.12)
    v += handWorth(g, side, T, plan)
    // 手里有几颗蛋才放得下后面的鸟
    v += Math.min(eggsOf(side), 3) * 0.12
  } else v += sum(side.food) * 0.01
  return v + aimWorth(g, side, T)
}

// ---------------- 候选动作 ----------------
const eggOrder = (g: Gauge, side: Side, T: number) => (slot: number) => {
  const p = perchAt(side, slot)!, b = birdOf(p.card)
  let v = 0
  for (let r = g.s.round; r < ROUNDS; r++) {
    const goal = GOALS[g.s.goals[r]!]!.goal, near = r === g.s.round ? 1 : 0.35
    if (goal.kind === 'nest' && !p.eggs && fits(b, goal.nest)) v += near
    if (goal.kind === 'rowEggs' && Math.floor(slot / COLS) === goal.row) v += near
    if (goal.kind === 'sets') { const lay = side.rows.map((x) => sum(x.map((q) => q.eggs))); if (lay[Math.floor(slot / COLS)] === Math.min(...lay)) v += near }
    if (goal.kind === 'full' && roomOf(p) === 1) v += near
  }
  if (side.bonus.some((id) => id > 0 && BONUSES[id - 1]!.bonus.kind === 'full')) v += roomOf(p) === 1 ? 1.4 : 1 / (1 + roomOf(p))
  // 自己会下蛋的鸟把窝留着；其余放进空位最多的，别把容量堵死
  if (b.tint !== 'white' && (b.op.do === 'egg' || (b.op.do === 'tuck' && b.op.then === 'egg')) && T > 2) v -= 0.8
  return v * g.mood.aims + roomOf(p) * 0.04
}
function layPlan(g: Gauge, side: Side, left: number, ok: (b: Bird) => boolean): number[] {
  const work: Side = { ...side, rows: side.rows.map((r) => r.map((p) => ({ ...p }))) }, T = turnsLeft(g.s, side), out: number[] = []
  while (out.length < left) {
    const slots = work.rows.flatMap((r, row) => r.flatMap((p, col) => (roomOf(p) > 0 && ok(birdOf(p.card)) ? [slotOf(row, col)] : [])))
    if (!slots.length) break
    const score = eggOrder(g, work, T), best = slots.reduce((a, b) => (score(b) > score(a) ? b : a))
    perchAt(work, best)!.eggs++
    out.push(best)
  }
  return out
}
/** 每种食物现在有多想要：手里的鸟缺它就加分 */
function foodWant(g: Gauge, side: Side, T: number): number[] {
  const want = side.food.map((n) => 0.5 / (1 + n)), plan = PLANS[Math.min(26, T)]!
  for (const card of side.hand) if (card) {
    const b = birdOf(card), rows = b.homes.filter((r) => side.rows[r]!.length < COLS)
    if (!rows.length || !lacking(b.cost, side.food)) continue
    const v = Math.max(...rows.map((r) => birdWorth(g, side, b, r, T, plan))) / (1 + lacking(b.cost, side.food))
    for (const f of new Set(b.cost)) if (f === ANY) want.forEach((_, i) => { want[i]! += v * 0.03 }); else if (b.cost.filter((x) => x === f).length > side.food[f]!) want[f]! += v * 0.22
  }
  return want
}
/** 默认付法里，先花掉最不缺的食物、从最不需要蛋的鸟上取蛋 */
function playAction(g: Gauge, side: Side, card: number, row: number): WingAction | null {
  if (playProblem(side, card, row)) return null
  const rest: Side = { ...side, hand: side.hand.filter((c) => c !== card) }
  const food = cheapest(birdOf(card).cost, side.food, foodWant(g, rest, turnsLeft(g.s, side))), eggs = pickEggs(side, EGG_COST[side.rows[row]!.length]!)
  if (!food || !eggs) return null
  const action = { type: 'play' as const, card, row, food, eggs }
  if (g.s.supplyRow === row) {
    const left = side.food.map((n, i) => n - food[i]!)
    const excess = Math.max(...left)
    if (excess >= 2 || (excess && turnsLeft(g.s, side) <= 2)) return { ...action, supply: left.indexOf(excess) }
  }
  return action
}
function mainActions(g: Gauge, side: Side): WingAction[] {
  const out: WingAction[] = []
  for (const row of [0, 1, 2]) if (row !== 1 || perches(side).some((p) => roomOf(p) > 0) || side.rows[1]!.some((p) => birdOf(p.card).tint === 'brown')) out.push({ type: 'act', row, skip: [] })
  if (side.flights) side.rows.forEach((birds, row) => {
    const egg = birds.findIndex(p => p.eggs > 0)
    if (egg >= 0 && birds.filter(p => birdOf(p.card).tint === 'brown').length >= 2) {
      out.push({ type: 'act', row, skip: [], reverseEgg: slotOf(row, egg) })
    }
  })
  for (const card of side.hand) if (card) for (const row of birdOf(card).homes) { const a = playAction(g, side, card, row); if (a) out.push(a) }
  return out
}
/** 一张手牌留着值多少：垫卡、弃牌时先扔最没用的 */
function keepWorth(g: Gauge, side: Side, card: number, T: number): number {
  if (!card) return 0
  const b = birdOf(card), plan = PLANS[Math.min(26, T)]!
  let v = 0
  for (const row of b.homes) if (side.rows[row]!.length < COLS) v = Math.max(v, birdWorth(g, side, b, row, T, plan) - EGG_COST[side.rows[row]!.length]! * 0.9 - lacking(b.cost, side.food) * 1.1 - b.cost.length * 0.3)
  return T <= 0 ? 0 : v
}
/** 对 wait 的回答：只看眼前，不推演，推演里也用它 */
function answer(g: Gauge): WingAction {
  const { s } = g, w = s.wait!, side = s.sides[w.seat]!, T = turnsLeft(s, side)
  switch (w.kind) {
    case 'dice': {
      const want = foodWant(g, side, T), top = Math.max(...want)
      const best = (die: number) => offers(s.tower[die]!, w.only).reduce((a, b) => (want[b]! > want[a]! ? b : a))
      const dice = s.tower.flatMap((f, i) => (offers(f, w.only).length ? [i] : [])).sort((a, b) => want[best(b)]! - want[best(a)]!)
      // 没有要的那种：能重掷就重掷，不花任何代价
      if (!dice.length) return { type: sameFaces(s) ? 'reroll' : 'pass' }
      if (sameFaces(s) && !w.only && want[best(dice[0]!)]! < top * 0.6) return { type: 'reroll' }
      if (w.stash) return { type: 'dice', take: [{ die: dice[0]!, food: w.only![0]! }] }
      // 拿到第一颗之后需求会变，所以逐颗重新估
      const take: Array<{ die: number; food: number }> = [], work: Side = { ...side, food: [...side.food] }
      let pool = dice
      while (take.length < w.left && pool.length) {
        const now = foodWant(g, work, T), pickFood = (die: number) => offers(s.tower[die]!, w.only).reduce((a, b) => (now[b]! > now[a]! ? b : a))
        const die = pool.reduce((a, b) => (now[pickFood(b)]! > now[pickFood(a)]! ? b : a)), food = pickFood(die)
        take.push({ die, food })
        work.food[food]!++
        pool = pool.filter((x) => x !== die)
      }
      return { type: 'dice', take }
    }
    case 'food': { const want = foodWant(g, side, T); return { type: 'food', food: w.from.reduce((a, b) => (want[b]! > want[a]! ? b : a)) } }
    case 'eggs': { const at = layPlan(g, side, w.left, (b) => fits(b, w.nest)); return at.length ? { type: 'eggs', at } : { type: 'pass' } }
    case 'cards': {
      const open = s.tray.flatMap((c, i) => (c ? [{ i, v: keepWorth(g, side, c, T) }] : [])).sort((a, b) => b.v - a.v)[0], deck = s.deck.length + s.discard.length > 0
      return open && (!deck || open.v > 5.2 * Math.min(1, T / 8)) ? { type: 'card', from: open.i } : deck ? { type: 'card', from: TRAY } : { type: 'pass' }
    }
    case 'tuck': case 'drop': {
      const hand = [...side.hand].map((c) => ({ c, v: keepWorth(g, side, c, T) })).sort((a, b) => a.v - b.v)
      if (w.kind === 'drop') return { type: 'cards', cards: [hand[0]!.c] }
      const worth = 1 + (w.then === 'draw' ? cardWorth(T) * 1.6 : w.then === 'egg' ? (roomOf(perchAt(side, slotOf(w.at.row, w.at.col))!) > 0 ? 1 : 0) : foodWorth(T))
      // 换来的不如这张牌的潜力就不垫；只有打得出来的牌才有潜力
      const cost = Math.max(0, hand[0]!.v - 2.6) * Math.min(1, T / 5) * 0.7
      return worth > cost ? { type: 'cards', cards: [hand[0]!.c] } : { type: 'pass' }
    }
    case 'spend': {
      const gainWorth = w.n * (w.get === 'dice' ? foodWorth(T) : cardWorth(T)), from = pickEggs(side, 1)
      return from && gainWorth > 1.02 ? { type: 'spend', at: from[0]! } : { type: 'pass' }
    }
    case 'use': return opWorth(w.op, T, side, null, s.sides.length) > 0.15 ? { type: 'use' } : { type: 'pass' }
    case 'echo': {
      const col = w.cols.reduce((a, b) => { const v = (c: number) => { const p = side.rows[w.at.row]![c]!; return opWorth(birdOf(p.card).op, T, side, p, s.sides.length) }; return v(b) > v(a) ? b : a })
      return { type: 'echo', col }
    }
    case 'bonus': return { type: 'bonus', card: side.offer.reduce((a, b) => (bonusHope(side, b, T) > bonusHope(side, a, T) ? b : a)) }
    case 'again': {
      const list = side.hand.flatMap((c) => { const a = c ? playAction(g, side, c, w.row) : null; return a ? [a] : [] })
      return bestOf(g, list, 0) ?? { type: 'pass' }
    }
  }
}
/** 一张奖励卡最后大概能拿几分 */
function bonusHope(side: Side, id: number, T: number): number {
  const b = BONUSES[id - 1]
  if (!b) return 0
  const future: Record<string, number> = { span: 0.11, nest: 0.12, full: 0.13, least: 0.09, stored: 0.12, meal: 0.035, homes: 0.12, hand: 0.13, line: 0.04, fine: 0.1 }
  const inHand = side.hand.filter((c) => { const x = c ? birdOf(c) : null, k = b.bonus; return x && (k.kind === 'span' ? x.span >= k.min && x.span <= k.max : k.kind === 'nest' ? fits(x, k.nest) : k.kind === 'meal' ? x.cost.length >= k.min : k.kind === 'homes' ? x.homes.length > 1 : k.kind === 'fine' ? x.points >= k.min : false) }).length
  return (bonusCount(side, id) + future[b.bonus.kind]! * T + inHand * 0.4) * b.each
}

// ---------------- 推演 ----------------
const NOTHING: GameEvent[] = []
/** 走一步主行动，并把自己这一步引出的选择都答完；停在下一个人行动之前 */
function advance(g: Gauge, a: WingAction, rng: Rng) {
  const { s, seat } = g
  NOTHING.length = 0
  apply(s, seat, a, rng, NOTHING)
  let guard = 0
  while (s.wait && s.phase !== 'over' && guard++ < 40) apply(s, s.wait.seat, answer({ ...g, seat: s.wait.seat }), rng, NOTHING)
}
function bestOf(g: Gauge, list: WingAction[], noise: number, rng?: Rng): WingAction | null {
  let best: WingAction | null = null, top = -Infinity
  for (const a of list) {
    const s = clone(g.s)
    advance({ ...g, s }, a, rng ?? rngFrom(7))
    const v = evaluate({ ...g, s }) + (noise && rng ? (rng() + rng() + rng() - 1.5) * noise : 0)
    if (v > top) { top = v; best = a }
  }
  return best
}
/** 把看不到的牌随机补上 */
function deal(s: WingState, seat: Seat, rng: Rng): WingState {
  const copy = clone(s), seen = new Set<number>()
  const see = (c: number) => { if (c) seen.add(c) }
  for (const p of copy.sides) { p.hand.forEach(see); perches(p).forEach((x) => see(x.card)) }
  copy.tray.forEach(see)
  const unseen = shuffle(rng, Array.from({ length: copy.sides.length > 2 ? KINDS * 2 : KINDS }, (_, i) => i + 1).filter((c) => !seen.has(c)))
  copy.deck = copy.deck.map(() => unseen.pop() ?? 1)
  copy.discard = copy.discard.map(() => unseen.pop() ?? 1)
  copy.sides.forEach((p, i) => { if (i !== seat) p.hand = p.hand.map((c) => c || (unseen.pop() ?? 1)) })
  const bonus = shuffle(rng, BONUSES.map((_, i) => i + 1).filter((c) => !copy.sides[seat]!.bonus.includes(c) && !copy.sides[seat]!.offer.includes(c)))
  copy.bonusDeck = copy.bonusDeck.map(() => bonus.pop() ?? 1)
  return copy
}
/** 只留下我一个人，后面的回合全是我的：互动很少，这样推演又快又够用 */
function alone(s: WingState, seat: Seat): WingState {
  const copy = clone(s)
  copy.sides = [copy.sides[seat]!]
  copy.first = copy.turn = 0
  copy.wait = null
  copy.tasks = []
  return copy
}
/** 别人到每一轮结束时，目标大概会有多少 */
function forecast(s: WingState, seat: Seat): number[][] {
  return s.goals.map((id, r) => s.sides.flatMap((p, i) => {
    if (i === seat) return []
    const now = goalCount(p, GOALS[id]!.goal), ahead = p.left + sum(TURNS.slice(s.round + 1, r + 1))
    return [now + Math.round(ahead * 0.13)]
  }))
}

function ponder(g: Gauge, list: WingAction[], rng: Rng): WingAction {
  const { s, seat } = g
  // 先用一步估值挑出最有希望的几个
  const ranked = list.map((a) => { const next = clone(s); advance({ ...g, s: next }, a, rngFrom(11)); return { a, v: evaluate({ ...g, s: next }), total: 0 } }).sort((a, b) => b.v - a.v)
  const T = turnsLeft(s, s.sides[seat]!), short = ranked.filter((x, i) => i < 5 && x.v > ranked[0]!.v - 6)
  if (short.length === 1) return short[0]!.a
  const rivals = forecast(s, seat), depth = Math.min(T, 7), rounds = 7
  for (let k = 0; k < rounds; k++) {
    // 每个候选用同一副补出来的牌、同一串随机数，比较才公平
    const base = alone(deal(s, seat, rng), seat), luck = Math.floor(rng() * 2 ** 32)
    for (const c of short) {
      const next = clone(base), dice = rngFrom(luck), me: Gauge = { s: next, seat: 0, mood: g.mood, rivals }
      const aim = () => {
        // 单人推演里名次没有意义，改用对别人的预测来算目标分
        next.sides[0]!.goals = next.sides[0]!.goals.map((v, r) => (r < s.round ? v : r < next.counts.length ? goalPoints(r, [next.counts[r]![0]!, ...rivals[r]!], s.options.goals)[0]! : v))
      }
      advance(me, c.a, dice)
      aim()
      for (let i = 1; i < depth && next.phase !== 'over'; i++) {
        const a = quick(me)
        if (!a) break
        advance(me, a, dice)
        aim()
      }
      c.total += evaluate(me)
    }
  }
  return short.reduce((a, b) => (b.total + b.v * 0.35 * rounds > a.total + a.v * 0.35 * rounds ? b : a)).a
}
/** 推演里后续回合的走法：一步估值 */
function quick(g: Gauge): WingAction | null {
  const list = mainActions(g, g.s.sides[g.seat]!)
  // 能打的牌太多时只看最有价值的几张，省时间
  if (list.length > 8) {
    const side = g.s.sides[g.seat]!, T = turnsLeft(g.s, side), plan = PLANS[Math.min(26, T)]!
    const rest = list.filter((a) => a.type === 'act'), plays = list.filter((a) => a.type === 'play').map((a) => ({ a, v: a.type === 'play' ? birdWorth(g, side, birdOf(a.card), a.row, T, plan) : 0 })).sort((a, b) => b.v - a.v).slice(0, 5)
    return bestOf(g, [...rest, ...plays.map((x) => x.a)], 0)
  }
  return bestOf(g, list, 0)
}

// ---------------- 开局 ----------------
function opening(s: WingState, seat: Seat, difficulty: Difficulty, rng: Rng): Opening {
  const side = s.sides[seat]!, hand = side.hand, goals = MOODS[difficulty]
  if (difficulty === 'easy') {
    const birds = shuffle(rng, hand).slice(0, 2 + Math.floor(rng() * 2))
    return { birds, foods: shuffle(rng, [0, 1, 2, 3, 4]).slice(0, 5 - birds.length), bonus: side.offer[Math.floor(rng() * side.offer.length)]! }
  }
  const g: Gauge = { s, seat, mood: goals, rivals: null }, plan = PLANS[26]!
  let best: Opening | null = null, top = -Infinity
  for (let mask = 0; mask < 32; mask++) {
    const birds = hand.filter((_, i) => mask & (1 << i))
    if (birds.length < 1 || birds.length > 4) continue
    // 只留用得上的食物：枚举所有组合
    for (let f = 0; f < 32; f++) {
      const foods = [0, 1, 2, 3, 4].filter((x) => f & (1 << x))
      if (foods.length !== 5 - birds.length) continue
      const have = [0, 1, 2, 3, 4].map((x) => (foods.includes(x) ? 1 : 0)), me: Side = { ...side, hand: birds, food: have }
      const now = birds.filter((c) => !lacking(birdOf(c).cost, have))
      let v = foods.length * 0.85
      for (const c of birds) {
        const b = birdOf(c), value = Math.max(...b.homes.map((row) => birdWorth(g, me, b, row, 24, plan)))
        v += value * 0.3 - lacking(b.cost, have) * 0.8 - b.cost.length * 0.35 + (now.includes(c) ? 0.8 : 0)
      }
      // 几只鸟能不能先后付得起
      const need = birds.flatMap((c) => birdOf(c).cost), short = lacking(need, have)
      v -= short * 0.45
      if (now.length) v += 1.2
      if (v > top) { top = v; best = { birds, foods, bonus: 0 } }
    }
  }
  const kept: Side = { ...side, hand: best!.birds }
  return { ...best!, bonus: side.offer.reduce((a, b) => (bonusHope(kept, b, 26) > bonusHope(kept, a, 26) ? b : a)) }
}

export function think(view: WingState, seat: Seat, difficulty: Difficulty, rng: Rng): WingAction {
  if (view.phase === 'open') return { type: 'keep', ...opening(view, seat, difficulty, rng) }
  const mood = MOODS[difficulty], side = view.sides[seat]!
  if (view.wait) {
    const g: Gauge = { s: view, seat, mood, rivals: null }
    // 轻松档下蛋、拿食物都凭感觉
    if (difficulty === 'easy' && view.wait.kind === 'dice' && !view.wait.stash) {
      const w = view.wait, dice = shuffle(rng, view.tower.map((_, i) => i)).filter((i) => offers(view.tower[i]!, w.only).length).slice(0, w.left)
      return dice.length ? { type: 'dice', take: dice.map((die) => ({ die, food: offers(view.tower[die]!, w.only)[0]! })) } : { type: sameFaces(view) ? 'reroll' : 'pass' }
    }
    return view.wait.kind === 'again' ? answer({ ...g, s: deal(view, seat, rng) }) : answer(g)
  }
  const s = deal(view, seat, rng), g: Gauge = { s, seat, mood, rivals: null }, list = mainActions(g, side)
  if (difficulty === 'hard') return ponder(g, list, rng)
  return bestOf(g, list, mood.noise, rng)!
}

/** 给界面用：这一排激活一次，眼下大约能收获什么 */
export { usable, atOf, facesOf }
