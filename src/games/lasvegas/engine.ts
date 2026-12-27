/** 拉斯维加斯：掷出手上全部骰子，选一个点数整组押进赌场；同数抵消，剩下的按数量拿钱。 */
import { randInt, rngFrom, rollDie, shuffle } from '../core/rng'
import type { GameEngine, GameEvent, Seat } from '../core/types'
import { chooseAction } from './ai'
import { afterPlacement, markSwap, nudgeSources, BILLS, CASINOS, cash, CHIPS, DICE, force, handLeft, MIN_POT, neutralEach, passBlock, rolled, ROUNDS, settleCasino, sum, type LvAction, type LvOptions, type LvState } from './rules'

/**
 * 给六座赌场发钞票，直接改传入的副本。
 * 牌堆不会见底：5 万以上的钞票有 26 张，每翻到一张就必定凑够一座赌场，而整局只发 24 座。
 */
function deal(s: LvState) {
  s.casinos = Array.from({ length: CASINOS }, () => {
    const bills: number[] = []
    while (sum(bills) < MIN_POT && s.deck.length) bills.push(s.deck.shift()!)
    return { bills: bills.sort((a, b) => b - a), dice: Array<number>(s.n + 1).fill(0), ...(s.big ? { big: [] } : {}) }
  })
  for (const face of s.smallPlan?.[s.round - 1] ?? []) s.casinos[face - 1]!.smallFirst = true
  delete s.swap
  if (s.swapNight && s.round % 2 === 0) {
    const pair = markSwap(s.casinos)
    if (pair) s.swap = { pair, placed: 0 }
  }
  s.deckLeft = s.deck.length
  s.hands = Array.from({ length: s.n }, () => ({ own: DICE, neutral: s.neutral, ...(s.big ? { big: true } : {}) }))
}

/** 全员押完：逐座赌场付钱，再开下一轮或结束 */
function settle(s: LvState, events: GameEvent[]) {
  const casinos = s.casinos.map(settleCasino)
  const income = Array<number>(s.n).fill(0)
  for (const { pays, back } of casinos) {
    for (const { party, bill } of pays) {
      if (party === s.n) s.discard.push(bill)
      else { s.wallets[party]!.push(bill); income[party]! += bill }
    }
    s.deck.push(...back)
  }
  s.income.push(income)
  s.last = { round: s.round, casinos }
  events.push({ type: 'settle', round: s.round, casinos, income })
  if (s.round === ROUNDS) {
    s.phase = 'over'
    s.casinos = s.casinos.map(({ dice }) => ({ bills: [], dice: dice.map(() => 0), ...(s.big ? { big: [] } : {}) }))
    s.deckLeft = s.deck.length
    events.push({ type: 'over' })
    return
  }
  s.round++
  s.first = (s.first + 1) % s.n
  s.turn = s.first
  s.phase = 'roll'
  deal(s)
  events.push({ type: 'round', round: s.round, seat: s.first })
}

/** 胜负：现金，再比张数，仍相同则并列 */
function ranking(s: LvState) {
  const best = Math.max(...s.wallets.map((_, i) => cash(s, i)))
  const rich = s.wallets.map((_, i) => i).filter((i) => cash(s, i) === best)
  const most = Math.max(...rich.map((i) => s.wallets[i]!.length))
  const winners = rich.filter((i) => s.wallets[i]!.length === most)
  const reason = winners.length > 1 ? `同为 ${best} 万、${most} 张钞票，并列获胜` : rich.length > 1 ? `同为 ${best} 万，钞票张数更多的获胜` : `带走 ${best} 万现金，全场最多`
  return { winners, reason }
}

export const engine: GameEngine<LvState, LvAction, LvOptions> = {
  defaultOptions: { secretCash: false, neutral: true, chips: true, big: false },
  init(players, seed, options) {
    const rng = rngFrom(seed)
    const n = players.length
    const first = randInt(rng, n)
    const s: LvState = {
      ...(options.secretCash === true ? { secretCash: true } : {}),
      n, neutral: neutralEach(n, options.neutral !== false), round: 1, first, turn: first, phase: 'roll',
      deck: shuffle(rng, BILLS.flatMap(([value, count]) => Array<number>(count).fill(value))), deckLeft: 0, discard: [],
      casinos: [], hands: [], roll: null, wallets: Array.from({ length: n }, () => []), income: [], last: null,
      chips: options.chips !== false ? Array<number>(n).fill(CHIPS) : [], passStreak: 0, big: !!options.big,
    }
    if (options.extVersion === 1) {
      const count = options.xSmallFirst
      if (count === 1 || count === 2) {
        const pick = rngFrom(seed ^ 0x5a17c0de)
        s.smallPlan = Array.from({ length: ROUNDS }, () => shuffle(pick, [1, 2, 3, 4, 5, 6]).slice(0, count))
      }
      if (options.xSwapNight === true) s.swapNight = true
      if (options.xNudge === true && options.chips === true) s.nudgeLeft = Array<boolean>(n).fill(true)
    }
    deal(s)
    return s
  },
  active: (s) => (s.phase === 'over' ? [] : [s.turn]),
  validate(s, seat, action) {
    if (s.phase === 'over') return '对局已经结束'
    if (seat !== s.turn) return '还没轮到你'
    if (!action || typeof action !== 'object') return '动作格式不正确'
    if (action.type !== 'place' && 'nudgeFrom' in action) return '借一步只能随押注使用'
    if (action.type === 'pass') return passBlock(s, seat)
    if (action.type === 'roll') return s.phase === 'roll' ? null : '已经掷过了，请选一个点数押下'
    if (action.type !== 'place') return '动作格式不正确'
    if (s.phase !== 'place') return '请先掷骰子'
    if (!Number.isInteger(action.face) || action.face < 1 || action.face > CASINOS) return '请选择 1 到 6 号赌场'
    if ('nudgeFrom' in action && !nudgeSources(s, seat, action.face).includes(action.nudgeFrom!)) return '需要剩余筹码、借步机会和相邻的自有普通骰'
    return handLeft(rolled(s, action.face)) ? null : `这次没有掷出 ${action.face} 点`
  },
  reduce(state, seat, action, ctx) {
    const s = structuredClone(state)
    const hand = s.hands[seat]!
    if (action.type === 'roll') {
      const rng = rngFrom(ctx.rand)
      const own = Array.from({ length: hand.own }, () => rollDie(rng))
      const neutral = Array.from({ length: hand.neutral }, () => rollDie(rng))
      // 大骰子还在手上时总是第一颗，点数另记一份
      const big = hand.big ? { big: own[0]! } : {}
      s.roll = { own, neutral, ...big }
      s.phase = 'place'
      return { state: s, events: [{ type: 'roll', seat, own: [...own], neutral: [...neutral], ...big }] }
    }
    const next = () => Array.from({ length: s.n }, (_, i): Seat => (seat + 1 + i) % s.n).find((i) => handLeft(s.hands[i]!) > 0)
    if (action.type === 'pass') {
      s.chips[seat]!--
      s.passStreak++
      s.roll = null
      s.phase = 'roll'
      s.turn = next()!
      return { state: s, events: [{ type: 'pass', seat }] }
    }
    const { nudgeFrom } = action
    if (nudgeFrom !== undefined) {
      s.nudgeLeft![seat] = false
      s.chips[seat]!--
    }
    const put = rolled(s, action.face, nudgeFrom), { own, neutral } = put
    const casino = s.casinos[action.face - 1]!, { dice } = casino
    dice[seat]! += force(put)
    dice[s.n]! += neutral
    if (put.big) { casino.big!.push(seat); hand.big = false }
    hand.own -= own
    hand.neutral -= neutral
    s.roll = null
    s.phase = 'roll'
    s.passStreak = 0
    const events: GameEvent[] = [{ type: 'place', seat, face: action.face, own, neutral, ...(nudgeFrom !== undefined ? { nudgeFrom } : {}), ...(put.big ? { big: true } : {}) }]
    if (s.swap) {
      s.casinos = afterPlacement(s)
      if (++s.swap.placed === 3) events.push({ type: 'swap', pair: [...s.swap.pair] })
    }
    const after = next()
    if (after === undefined) settle(s, events)
    else s.turn = after
    return { state: s, events }
  },
  result(s) {
    return s.phase === 'over' ? { ...ranking(s), scores: s.wallets.map((_, i) => cash(s, i)) } : null
  },
  ai: chooseAction,
  /** 牌堆顺序谁都不知道，只告诉还剩几张；事件里没有秘密 */
  view: ({ smallPlan: _plan, ...s }, seat) => ({
    ...s, deck: [],
    ...(s.secretCash && s.phase !== 'over' ? {
      wallets: s.wallets.map((w, i) => i === seat ? w : []),
      income: s.income.map(row => row.map((v, i) => i === seat ? v : 0)),
      last: null,
    } : {}),
  }),
  // 各台当轮派彩过程公开，历史账本、累计金额和张数只发给本人。
  viewEvents: (events, seat, s) => !s.secretCash || s.phase === 'over' ? events : events.map(e =>
    e.type === 'settle' ? { ...e, income: e.income.map((v: number, i: number) => i === seat ? v : 0) } : e),
  score: (s, seat) => s.secretCash && s.phase !== 'over' ? '现金保密' : `${cash(s, seat)} 万`,
}
