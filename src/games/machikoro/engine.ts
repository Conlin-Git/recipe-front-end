import { randInt, rngFrom, rollDie, shuffle } from '../core/rng'
import type { GameEngine, GameEvent } from '../core/types'
import { chooseAction } from './ai'
import { CARD, cardsFor, MARK, type CardId } from './cards'
import { priceOf, refundOf, canPlus, canReroll, count, goal, has, minor, settle, total, type MachiAction, type MachiOptions, type MachiState, type Pile, type Town } from './rules'

/** 每人最多 100 回合，防止随机乱玩拖不到结局 */
export const TURN_LIMIT = 100
export const MARK_VALUE = 1000
const STACKS = 10

/** 高低点市场的三类：触发点数到 6 为止、7 点起、紫色，各自摆几摞 */
const BANDS: Array<{ stacks: number; fits: (id: CardId) => boolean }> = [
  { stacks: 5, fits: (id) => CARD[id].color !== 'purple' && CARD[id].hi <= 6 },
  { stacks: 5, fits: (id) => CARD[id].color !== 'purple' && CARD[id].hi > 6 },
  { stacks: 2, fits: (id) => CARD[id].color === 'purple' },
]
function put(piles: Pile[], card: CardId) {
  const pile = piles.find((p) => p.card === card)
  if (pile) pile.left++
  else piles.push({ card, left: 1 })
}
/** 港口扩展：翻牌直到有 10 摞不同的建筑，重复的叠上去。 */
function refill(piles: Pile[], deck: CardId[], highlow = false) {
  if (!highlow) { while (piles.length < STACKS && deck.length) put(piles, deck.pop()!); return }
  // 牌堆仍是洗好的一摞，按类挑着翻，和分成三副各洗各的一样；某一类翻完就不再补
  for (const { stacks, fits } of BANDS) while (piles.filter((p) => fits(p.card)).length < stacks) {
    const next = deck.findIndex(fits)
    if (next === -1) break
    put(piles, deck.splice(next, 1)[0]!)
  }
}

const owns = (t: Town, id: unknown): id is CardId => typeof id === 'string' && Object.hasOwn(CARD, id) && count(t, id as CardId) > 0

export const engine: GameEngine<MachiState, MachiAction, MachiOptions> = {
  defaultOptions: { harbor: false, highlow: false },
  init(players, seed, options) {
    const harbor = !!options.harbor, highlow = harbor && options.highlow === true
    // 紫卡按人数放（每人限一张），其余每种 6 张；起始的麦田和面包店不占供应
    const supply = cardsFor(harbor).map((c) => ({ card: c.id, left: c.color === 'purple' ? players.length : 6 }))
    const piles: Pile[] = harbor ? [] : supply
    const rng = rngFrom(seed)
    const deck: CardId[] = harbor ? shuffle(rng, supply.flatMap((p) => Array<CardId>(p.left).fill(p.card))) : []
    refill(piles, deck, highlow)
    return {
      ...(options.extVersion === 1 && options.xLastShop === true ? { lastShop: true } : {}),
      ...(options.extVersion === 1 && options.xLocalTrain === true ? { localTrain: true } : {}),
      harbor, towns: players.map(() => ({ coins: 3, cards: { wheat: 1, bakery: 1 }, marks: [] })),
      turn: randInt(rng, players.length), turns: 0, phase: 'roll', dice: [], plus: 0, rerolled: false, again: false, piles, deck, deckLeft: deck.length, winner: null, highlow,
    }
  },
  active: (s) => (s.phase === 'over' ? [] : [s.turn]),
  validate(s, seat, action) {
    if (s.phase === 'over') return '对局已经结束'
    if (seat !== s.turn) return '还没轮到你'
    if (!action || typeof action !== 'object') return '动作格式不正确'
    const me = s.towns[seat]!
    const rival = (t: unknown) => (Number.isInteger(t) && (t as number) >= 0 && (t as number) < s.towns.length && t !== seat ? s.towns[t as number]! : null)
    switch (action.type) {
      case 'roll':
        if (s.phase !== 'roll') return '这回合已经掷过骰子了'
        if (action.dice !== 1 && action.dice !== 2) return '只能掷 1 颗或 2 颗'
        return action.dice === 2 && !has(me, 'station') ? '建成火车站后才能掷两颗' : null
      case 'reroll':
        if (s.phase !== 'rolled') return '现在不能重掷'
        return canReroll(s) ? null : s.rerolled ? '每回合只能重掷一次' : '建成广播塔后才能重掷'
      case 'keep':
        if (s.phase !== 'rolled') return '现在不需要确认点数'
        return action.plus && !canPlus(s) ? '有港口且两骰合计 10 点以上才能加 2' : null
      case 'tv':
        if (s.phase !== 'tv') return '现在不能收钱'
        return rival(action.target) ? null : '请选一位对手'
      case 'trade': {
        if (s.phase !== 'trade') return '现在不能交换建筑'
        const foe = rival(action.target)
        if (!foe) return '请选一位对手'
        if (!owns(me, action.give) || !owns(foe, action.take)) return '没有这张建筑'
        return minor(action.give) && minor(action.take) ? null : '紫色建筑不能交换'
      }
      case 'notrade': return s.phase === 'trade' ? null : '现在不需要交换'
      case 'buy': {
        if (s.phase !== 'buy') return '先掷骰子再买'
        const pile = s.piles.find((p) => p.card === action.card)
        if (!pile || !pile.left) return '这种建筑已经卖完了'
        const def = CARD[pile.card]
        if (def.color === 'purple' && count(me, def.id)) return '紫色建筑每种只能有一张'
        const cost = priceOf(s, pile.card)
        return me.coins < cost ? `还差 ${cost - me.coins} 块` : null
      }
      case 'build': {
        if (s.phase !== 'buy') return '先掷骰子再建'
        const def = goal(s).find((m) => m.id === action.mark)
        if (!def) return '没有这个地标'
        if (has(me, def.id)) return '这个地标已经建成了'
        return me.coins < def.cost ? `还差 ${def.cost - me.coins} 块` : null
      }
      case 'pass': return s.phase === 'buy' ? null : '现在不能结束回合'
      default: return '动作格式不正确'
    }
  },
  reduce(prev, seat, action, ctx) {
    const s: MachiState = { ...prev, towns: prev.towns.map((t) => ({ coins: t.coins, cards: { ...t.cards }, marks: [...t.marks] })), piles: prev.piles.map((p) => ({ ...p })), deck: [...prev.deck], dice: [...prev.dice] }
    const events: GameEvent[] = []
    const rng = rngFrom(ctx.rand)
    const me = s.towns[seat]!
    switch (action.type) {
      case 'roll': case 'reroll': {
        s.rerolled = action.type === 'reroll'
        const n = action.type === 'reroll' ? s.dice.length : action.dice
        s.dice = Array.from({ length: n }, () => rollDie(rng))
        s.plus = 0
        events.push({ type: 'roll', seat, dice: s.dice, again: s.rerolled })
        s.phase = 'rolled'
        if (!canReroll(s) && !canPlus(s)) resolve(s, events, rng)
        break
      }
      case 'keep':
        if (action.plus) { s.plus = 2; events.push({ type: 'plus', seat, total: total(s) }) }
        resolve(s, events, rng)
        break
      case 'tv': {
        const foe = s.towns[action.target]!
        const amount = Math.min(5, foe.coins)
        foe.coins -= amount
        me.coins += amount
        if (amount) events.push({ type: 'income', seat, card: 'tv', amount, from: action.target })
        afterTv(s, events)
        break
      }
      case 'trade': {
        const foe = s.towns[action.target]!
        const move = (from: Town, to: Town, id: CardId) => { if (count(from, id) === 1) delete from.cards[id]; else from.cards[id]!--; to.cards[id] = count(to, id) + 1 }
        move(me, foe, action.give)
        move(foe, me, action.take)
        events.push({ type: 'trade', seat, target: action.target, give: action.give, take: action.take })
        openShop(s, events)
        break
      }
      case 'notrade': openShop(s, events); break
      case 'buy': {
        const pile = s.piles.find((p) => p.card === action.card)!
        const cost = priceOf(s, action.card), refund = refundOf(s, action.card)
        me.coins += refund - cost
        me.cards[action.card] = count(me, action.card) + 1
        events.push({ type: 'buy', seat, card: action.card, ...(s.lastShop || s.localTrain ? { cost, refund } : {}) })
        if (--pile.left === 0 && s.harbor) {
          s.piles = s.piles.filter((p) => p !== pile)
          const before = s.piles.map((p) => p.card)
          refill(s.piles, s.deck, s.highlow)
          s.deckLeft = s.deck.length
          const fresh = s.piles.filter((p) => !before.includes(p.card)).map((p) => p.card)
          if (fresh.length) events.push({ type: 'restock', cards: fresh })
        }
        endTurn(s, events)
        break
      }
      case 'build':
        me.coins -= MARK[action.mark].cost
        me.marks.push(action.mark)
        events.push({ type: 'build', seat, mark: action.mark })
        if (goal(s).every((m) => has(me, m.id))) { s.winner = seat; s.phase = 'over'; events.push({ type: 'win', seat }) } else endTurn(s, events)
        break
      case 'pass':
        if (has(me, 'airport')) { me.coins += 10; events.push({ type: 'airport', seat, amount: 10 }) } else events.push({ type: 'pass', seat })
        endTurn(s, events)
        break
    }
    return { state: s, events }
  },
  result(s) {
    if (s.phase !== 'over') return null
    const scores = s.towns.map((t) => t.marks.length)
    if (s.winner !== null) return { winners: [s.winner], scores, reason: `第 ${Math.floor(s.turns / s.towns.length) + 1} 轮率先建成全部 ${goal(s).length} 个地标` }
    const worth = s.towns.map((t) => t.marks.length * MARK_VALUE + t.coins)
    return { winners: worth.flatMap((w, i) => (w === Math.max(...worth) ? [i] : [])), scores, reason: `满 ${TURN_LIMIT} 轮，按每座地标 ${MARK_VALUE} 金加现金排名，同值并列` }
  },
  // 玩家条上显示已建成的地标数
  score: (s, seat) => s.towns[seat]!.marks.length,
  view: (s) => ({ ...s, deck: [] }),
  ai: chooseAction,
}

/** 点数确定后结算收入，再进入选目标或购买阶段。 */
function resolve(s: MachiState, events: GameEvent[], rng: () => number) {
  const sum = total(s)
  const me = s.towns[s.turn]!
  s.again = s.dice.length === 2 && s.dice[0] === s.dice[1] && has(me, 'park')
  let tuna = 0
  if (sum >= 12 && s.towns.some((t) => count(t, 'tuna') && has(t, 'harbor'))) {
    const dice = [rollDie(rng), rollDie(rng)]
    tuna = dice[0]! + dice[1]!
    events.push({ type: 'tuna', dice, total: tuna })
  }
  const { coins, steps } = settle(s.towns, s.turn, sum, tuna)
  coins.forEach((c, i) => { s.towns[i]!.coins = c })
  events.push({ type: 'settle', total: sum, quiet: !steps.length })
  for (const step of steps) events.push({ type: 'income', ...step })
  const six = sum === 6
  if (six && count(me, 'tv') && s.towns.some((t, i) => i !== s.turn && t.coins > 0)) s.phase = 'tv'
  else afterTv(s, events)
}
function afterTv(s: MachiState, events: GameEvent[]) {
  const tradable = (t: Town) => (Object.keys(t.cards) as CardId[]).some(minor)
  if (total(s) === 6 && count(s.towns[s.turn]!, 'business') && tradable(s.towns[s.turn]!) && s.towns.some((t, i) => i !== s.turn && tradable(t))) s.phase = 'trade'
  else openShop(s, events)
}
function openShop(s: MachiState, events: GameEvent[]) {
  const me = s.towns[s.turn]!
  // 市政厅：买之前一块钱都没有，先补 1 块
  if (s.harbor && me.coins === 0) { me.coins = 1; events.push({ type: 'cityhall', seat: s.turn, amount: 1 }) }
  s.phase = 'buy'
}
function endTurn(s: MachiState, events: GameEvent[]) {
  s.turns++
  if (s.again) events.push({ type: 'again', seat: s.turn })
  else s.turn = (s.turn + 1) % s.towns.length
  Object.assign(s, { again: false, rerolled: false, plus: 0, phase: s.turns >= TURN_LIMIT * s.towns.length ? 'over' : 'roll' } satisfies Partial<MachiState>)
}
