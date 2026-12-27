import { randInt, rngFrom, rollDie, shuffle } from '../core/rng'
import type { GameEngine, GameEvent, Seat } from '../core/types'
import { decide } from './ai'
import { BOARD, DECK_NAME, DECKS, GROUPS, isLot, JAIL, lotAt, LOTS, SIZE, STATION, UTILITY } from './data'
import {
  canSign, signRefund, renewalRefund, alive, BAIL, buildProblem, canManage, canOffer, canRaise, canRedeem, claimant, claimsOf, debtor, HARD_CAP, HOTEL, levelAfterSale, liquid, minBid, mortgageProblem, mortgageValue, netWorth, ownedBy,
  redeemCost, redeemProblem, rentOf, SALARY, sellProblem, START_CASH, takeoverFee, tradeProblem,
  type Bundle, type MonopolyAction, type MonopolyState, type PlayerState,
} from './rules'

export interface MonopolyOptions { extVersion?: 1; xFirstBid?: boolean; xRenewal?: 0 | 10 | 20; rounds: number; auctions: boolean; /** 开局每人发两块地 */ deal: boolean }
interface Game { s: MonopolyState; events: GameEvent[]; rng: () => number }

const note = (g: Game, seat: Seat | null, text: string) => { g.s.log.push({ seat, text }); if (g.s.log.length > 40) g.s.log.shift() }

// ---------------- 钱：所有收付都走这里，界面与测试据此核对流水 ----------------

function pay(g: Game, from: Seat | null, to: Seat | null, amount: number, why: string) {
  if (!amount) return
  if (from !== null) g.s.players[from]!.cash -= amount
  if (to !== null) g.s.players[to]!.cash += amount
  g.events.push({ type: 'pay', from, to, amount, why })
}
function charge(g: Game, from: Seat, to: Seat | null, amount: number, why: string) {
  if (amount > 0) g.s.debts.push({ from, to, amount, why })
}
/** 依次处理接手的抵押地、欠款、破产拍卖，然后决定下一个阶段。欠款人现金不够时停在 debt 阶段等他筹钱。 */
function proceed(g: Game): void {
  const { s } = g
  if (s.claims?.length) { s.phase = 'claim'; return }
  while (s.debts.length) {
    const d = s.debts[0]!
    if (s.players[d.from]!.cash < d.amount) {
      if (s.phase !== 'debt') { s.phase = 'debt'; g.events.push({ type: 'debt', seat: d.from, amount: d.amount }) }
      return
    }
    pay(g, d.from, d.to, d.amount, d.why)
    note(g, d.from, d.to === null ? `付 ${d.amount} 元（${d.why}）` : `付给 @${d.to} ${d.amount} 元（${d.why}）`)
    s.debts.shift()
  }
  if (s.estate?.length) return openAuction(g, s.estate.shift()!, s.turn + 1)
  // 当前玩家破产：后事都处理完才轮到下一位
  if (s.players[s.turn]!.out) return nextTurn(g)
  if (s.walk) { const steps = s.walk; s.walk = 0; step(g, s.turn, steps); land(g); return proceed(g) }
  s.phase = s.forSale !== null ? 'buy' : s.back ?? (s.again ? 'roll' : 'end')
  s.back = null
}

// ---------------- 移动与落地 ----------------

function step(g: Game, seat: Seat, steps: number) {
  const p = g.s.players[seat]!
  const path = Array.from({ length: Math.abs(steps) }, (_, i) => (p.pos + (i + 1) * Math.sign(steps) + SIZE) % SIZE)
  g.events.push({ type: 'move', seat, path })
  p.pos = path.at(-1)!
  if (steps > 0 && path.includes(0)) { pay(g, null, seat, SALARY, '经过起点'); note(g, seat, `经过起点，领 ${SALARY} 元`) }
}
function toJail(g: Game, seat: Seat) {
  const p = g.s.players[seat]!
  p.pos = JAIL
  p.jail = 1
  g.s.again = false
  g.events.push({ type: 'jail', seat })
  note(g, seat, '进了监狱')
}
function land(g: Game, boost = false) {
  const { s } = g, seat = s.turn, p = s.players[seat]!, space = BOARD[p.pos]!
  if (isLot(space)) {
    const owner = s.owner[p.pos]
    if (owner === null) { s.forSale = p.pos; return }
    const rent = owner === seat ? 0 : rentOf(s, p.pos, s.dice![0] + s.dice![1], boost)
    if (rent) charge(g, seat, owner!, rent, `${space.name}租金`)
  } else if (space.kind === 'tax') charge(g, seat, null, space.amount!, space.name)
  else if (space.kind === 'police') toJail(g, seat)
  else if (space.kind === 'chance' || space.kind === 'fate') draw(g, space.kind === 'chance' ? 0 : 1)
}
function returnPardon(s: MonopolyState, deck: number) {
  const id = DECKS[deck]!.findIndex(c => c.effect.do === 'free')
  if (!s.piles[deck]!.includes(id)) s.piles[deck]!.push(id)
  s.left[deck] = s.piles[deck]!.length
}
function draw(g: Game, deck: 0 | 1) {
  const { s } = g, seat = s.turn, p = s.players[seat]!
  // 旧存档可能只有未抽过的牌，按原顺序保留队首，仅补回缺少的非持有卡。
  const pile = s.piles[deck]
  const held = s.players.some(q => q.pardons.includes(deck))
  if (pile.length < DECKS[deck].length - Number(held)) {
    const missing = DECKS[deck].flatMap((c, i) => pile.includes(i) || (held && c.effect.do === 'free') ? [] : [i])
    pile.push(...shuffle(g.rng, missing))
  }
  const id = pile.shift()!
  const { text, effect } = DECKS[deck][id]!
  if (effect.do !== 'free') pile.push(id)
  s.left[deck] = pile.length
  g.events.push({ type: 'card', seat, deck, id })
  note(g, seat, `抽到${DECK_NAME[deck]}：${text}`)
  const others = alive(s).filter((o) => o !== seat)
  switch (effect.do) {
    case 'goto': step(g, seat, (effect.at - p.pos + SIZE) % SIZE || SIZE); return land(g)
    case 'back': step(g, seat, -effect.steps); return land(g)
    case 'station': case 'utility': {
      const distance = (at: number) => (at - p.pos + SIZE) % SIZE || SIZE
      step(g, seat, Math.min(...GROUPS[effect.do === 'station' ? STATION : UTILITY]!.map(distance)))
      return land(g, true)
    }
    case 'jail': return toJail(g, seat)
    case 'free': p.pardons.push(deck); return
    case 'cash': return effect.amount > 0 ? pay(g, null, seat, effect.amount, DECK_NAME[deck]) : charge(g, seat, null, -effect.amount, DECK_NAME[deck])
    case 'each': for (const o of others) effect.amount > 0 ? charge(g, o, seat, effect.amount, '生日礼金') : charge(g, seat, o, -effect.amount, '群红包'); return
    case 'repair': return charge(g, seat, null, ownedBy(s, seat).reduce((sum, at) => sum + (s.houses[at] === HOTEL ? effect.hotel : s.houses[at]! * effect.house), 0), '房屋维修')
  }
}

function roll(g: Game) {
  const { s } = g, seat = s.turn, p = s.players[seat]!
  const dice: [number, number] = [rollDie(g.rng), rollDie(g.rng)]
  const total = dice[0] + dice[1], double = dice[0] === dice[1]
  s.dice = dice
  s.again = false
  g.events.push({ type: 'dice', seat, dice })
  if (p.jail) {
    if (!double && p.jail < 3) { p.jail++; note(g, seat, `掷出 ${dice[0]} + ${dice[1]}，没能出狱`); s.phase = 'end'; return }
    if (double) note(g, seat, `掷出双 ${dice[0]}，出狱`)
    else { charge(g, seat, null, BAIL, '出狱罚款'); note(g, seat, '第三回合仍未掷出双数，付罚款出狱') }
    p.jail = 0
    g.events.push({ type: 'free', seat })
    s.walk = total
    return proceed(g)
  }
  s.doubles = double ? s.doubles + 1 : 0
  if (s.doubles === 3) { note(g, seat, '连续三次双数，超速了'); toJail(g, seat); return proceed(g) }
  s.again = double
  note(g, seat, `掷出 ${dice[0]} + ${dice[1]}${double ? '，还能再掷一次' : ''}`)
  step(g, seat, total)
  land(g)
  proceed(g)
}

// ---------------- 拍卖、交易、破产、换人 ----------------

/** 从 first 开始轮流叫价 */
function openAuction(g: Game, at: number, first: Seat) {
  const { s } = g, n = s.players.length
  s.auction = { at, bid: 0, bidder: null, queue: Array.from({ length: n }, (_, i) => (first + i) % n).filter((o) => !s.players[o]!.out) }
  s.phase = 'auction'
  g.events.push({ type: 'auction', at })
  advanceAuction(g)
}
/** 跳过出不起最低加价的人；只剩领先者或没人时落槌 */
function advanceAuction(g: Game) {
  const { s } = g, a = s.auction!
  while (a.queue.length && a.queue[0] !== a.bidder && s.players[a.queue[0]!]!.cash < minBid(a)) a.queue.shift()
  if (a.queue.length && a.queue[0] !== a.bidder) return
  if (a.bidder !== null) {
    pay(g, a.bidder, null, a.bid, '拍卖')
    if (a.signed === a.bidder) {
      pay(g, null, a.bidder, signRefund(a.bid), '首拍签')
      note(g, a.bidder, `首拍签返还 ${signRefund(a.bid)} 元`)
    }
    s.owner[a.at] = a.bidder
    g.events.push({ type: 'own', seat: a.bidder, at: a.at })
    note(g, a.bidder, `以 ${a.bid} 元拍下${lotAt(a.at).name}`)
  } else note(g, null, `${lotAt(a.at).name}流拍`)
  s.auction = null
  proceed(g)
}
/** 地换主人；抵押中的要由新主人决定立即赎回还是只付利息 */
function hand(s: MonopolyState, at: number, to: Seat) {
  s.owner[at] = to
  if (s.mortgaged[at]) (s.claims ??= []).push({ seat: to, at })
}
function transfer(s: MonopolyState, from: Seat, to: Seat, b: Bundle) {
  for (const at of b.lots) hand(s, at, to)
  s.players[to]!.pardons.push(...s.players[from]!.pardons.splice(0, b.pardons))
}
function bankrupt(g: Game, seat: Seat) {
  const { s } = g, p = s.players[seat]!, heir = s.debts[0]!.to
  let refund = 0
  const lots = ownedBy(s, seat)
  for (const at of lots) {
    const level = s.houses[at]!
    if (level === HOTEL) s.bank.hotels++
    else s.bank.houses += level
    refund += (level * lotAt(at).house) / 2
    s.houses[at] = 0
    if (heir !== null) hand(s, at, heir)
    else { s.owner[at] = null; s.mortgaged[at] = false }
  }
  pay(g, null, seat, refund, '变卖房屋')
  pay(g, seat, heir, p.cash, '破产清算')
  if (heir !== null) s.players[heir]!.pardons.push(...p.pardons)
  else p.pardons.forEach(deck => returnPardon(s, deck))
  p.pardons = []
  p.out = true
  p.jail = 0
  s.debts = s.debts.filter((d) => d.from !== seat && d.to !== seat)
  g.events.push({ type: 'bankrupt', seat, to: heir })
  const estate = heir === null && s.auctions ? lots : []
  note(g, seat, heir !== null ? `破产，资产归 @${heir}` : estate.length ? '破产，资产收归银行，地产逐块拍卖' : '破产，资产收归银行')
  const rest = alive(s)
  if (rest.length === 1) return finish(g, rest, '其他玩家全部破产')
  s.estate = [...(s.estate ?? []), ...estate]
  if (seat === s.turn) { s.forSale = null; s.walk = 0 }
  s.phase = 'end'
  proceed(g)
}
function nextTurn(g: Game) {
  const { s } = g, n = s.players.length
  const order = (seat: Seat) => (seat - s.start + n) % n
  let next = (s.turn + 1) % n
  while (s.players[next]!.out) next = (next + 1) % n
  if (order(next) <= order(s.turn)) s.round++
  const cap = s.cap || HARD_CAP
  if (s.round > cap) {
    s.round = cap
    const top = Math.max(...alive(s).map((seat) => netWorth(s, seat)))
    return finish(g, alive(s).filter((seat) => netWorth(s, seat) === top), `打满 ${cap} 回合，按总资产排名`)
  }
  s.turn = next
  s.phase = 'roll'
  s.doubles = 0
  s.again = false
  s.back = null
  s.players[next]!.offers = 0
  g.events.push({ type: 'turn', seat: next })
}
function finish(g: Game, winners: Seat[], reason: string) {
  Object.assign(g.s, { phase: 'over', winners, reason, debts: [], forSale: null, auction: null, trade: null, claims: [], estate: [], back: null })
  g.events.push({ type: 'over', winners })
}

/** 开局发地：每人两块，按标价付钱。最贵的两块合计 750 元，不会付不起 */
function dealLots(s: MonopolyState, rng: () => number) {
  const deck = shuffle(rng, LOTS)
  const got = s.players.map((p, seat) => deck.slice(seat * 2, seat * 2 + 2).map((at) => { s.owner[at] = seat; p.cash -= lotAt(at).price; return lotAt(at).name }))
  s.log.push({ seat: null, text: `开局发地，按标价付钱：${got.map((names, seat) => `@${seat} ${names.join('、')}`).join('；')}` })
}

const PHASE_HINT: Record<string, string> = { buy: '先决定买不买这块地', auction: '正在拍卖', debt: '先付清欠款', trade: '等对方回应交易', claim: '先处理接手的抵押地', end: '本回合已经掷过骰子', roll: '先掷骰子' }

export const engine: GameEngine<MonopolyState, MonopolyAction, MonopolyOptions> = {
  defaultOptions: { rounds: 30, auctions: true, deal: false },
  init(players, seed, options) {
    const rng = rngFrom(seed)
    const rounds = Number(options.rounds)
    const start = randInt(rng, players.length)
    const blank = (): PlayerState => ({ cash: START_CASH, pos: 0, jail: 0, pardons: [], out: false, offers: 0, refused: [] })
    const s: MonopolyState = {
      ...(options.extVersion === 1 && (options.xRenewal === 10 || options.xRenewal === 20) ? { renewal: { first: randInt(rngFrom(seed), STATION), amount: options.xRenewal, paidRound: 0 } } : {}),
      ...(options.extVersion === 1 && options.auctions === true && options.xFirstBid === true ? { signatures: players.map(() => true) } : {}),
      players: players.map(blank), owner: Array<Seat | null>(SIZE).fill(null), houses: Array<number>(SIZE).fill(0), mortgaged: Array<boolean>(SIZE).fill(false),
      bank: { houses: 32, hotels: 12 }, start, turn: start, round: 1, cap: Number.isInteger(rounds) && rounds > 0 ? Math.min(rounds, HARD_CAP) : 0, auctions: options.auctions !== false,
      phase: 'roll', dice: null, doubles: 0, again: false, forSale: null, walk: 0, debts: [], auction: null, trade: null, claims: [], estate: [], back: null,
      piles: [shuffle(rng, DECKS[0].map((_, i) => i)), shuffle(rng, DECKS[1].map((_, i) => i))], left: [DECKS[0].length, DECKS[1].length], log: [], winners: null, reason: '',
    }
    if (options.deal === true) dealLots(s, rng)
    return s
  },
  active(s) {
    if (s.phase === 'over') return []
    if (s.phase === 'auction') return [s.auction!.queue[0]!]
    if (s.phase === 'trade') return [s.trade!.to]
    return [debtor(s) ?? claimant(s) ?? s.turn]
  },
  validate(s, seat, action) {
    if (s.phase === 'over') return '对局已经结束'
    const p = s.players[seat]
    if (!action || typeof action !== 'object' || !p) return '无法识别的操作'
    if (!engine.active(s).includes(seat)) return '还没轮到你'
    const at = (action as { at?: unknown }).at as number
    switch (action.type) {
      case 'roll': return s.phase === 'roll' ? null : PHASE_HINT[s.phase]!
      case 'bail': return s.phase !== 'roll' || !p.jail ? '你不在监狱里' : p.cash < BAIL ? '现金不够，先抵押或变卖' : null
      case 'pardon': return s.phase !== 'roll' || !p.jail ? '你不在监狱里' : p.pardons.length ? null : '你没有出狱卡'
      case 'buy': return s.phase !== 'buy' ? '现在没有可买的地' : p.cash < lotAt(s.forSale!).price ? '现金不够，可以先抵押或放弃' : null
      case 'decline': return s.phase === 'buy' ? null : '现在没有可买的地'
      case 'bid': {
        if (s.phase !== 'auction') return '现在没有拍卖'
        if (action.sign !== undefined && typeof action.sign !== 'boolean') return '请选择是否用签'
        if (action.sign && !canSign(s, seat)) return '首拍签每人一次，仅在尚无人报价时可用'
        if (!Number.isInteger(action.amount) || action.amount < minBid(s.auction!)) return `至少出价 ${minBid(s.auction!)} 元`
        return action.amount > p.cash ? '现金不够' : null
      }
      case 'pass': return s.phase === 'auction' ? null : '现在没有拍卖'
      case 'build': return canManage(s, seat) ? buildProblem(s, seat, at) : '现在不能盖房'
      case 'redeem': return canRedeem(s, seat, at) ? redeemProblem(s, seat, at) : '现在不能赎回'
      case 'sell': return canRaise(s, seat) ? sellProblem(s, seat, at) : '现在不能拆房'
      case 'mortgage': return canRaise(s, seat) ? mortgageProblem(s, seat, at) : '现在不能抵押'
      case 'offer': return canOffer(s, seat) ? tradeProblem(s, seat, action.to, action.give, action.want) : p.offers ? '这回合发起交易的次数用完了' : '现在不能发起交易'
      case 'accept': case 'reject': return s.phase === 'trade' ? null : '没有待回应的交易'
      case 'hold': return s.phase === 'claim' ? null : '没有刚接手的抵押地'
      case 'bankrupt': return s.phase !== 'debt' ? '还没到破产的地步' : liquid(s, seat) >= s.debts[0]!.amount ? '变卖或抵押资产还付得起' : null
      case 'end': return s.phase === 'end' ? null : PHASE_HINT[s.phase]!
      default: return '无法识别的操作'
    }
  },
  reduce(state, seat, action, ctx) {
    const s = JSON.parse(JSON.stringify(state)) as MonopolyState
    const g: Game = { s, events: [], rng: rngFrom(ctx.rand) }
    const p = s.players[seat]!
    switch (action.type) {
      case 'roll': roll(g); break
      case 'bail': pay(g, seat, null, BAIL, '出狱罚款'); p.jail = 0; g.events.push({ type: 'free', seat }); note(g, seat, `付 ${BAIL} 元出狱`); break
      case 'pardon': returnPardon(s, p.pardons.shift()!); p.jail = 0; g.events.push({ type: 'free', seat }); note(g, seat, '用出狱卡出狱'); break
      case 'buy': {
        const at = s.forSale!
        pay(g, seat, null, lotAt(at).price, '买地')
        s.owner[at] = seat
        s.forSale = null
        g.events.push({ type: 'own', seat, at })
        note(g, seat, `买下${lotAt(at).name}`)
        proceed(g)
        break
      }
      case 'decline': {
        const at = s.forSale!
        s.forSale = null
        note(g, seat, `没有买${lotAt(at).name}`)
        g.events.push({ type: 'decline', seat, at })
        if (!s.auctions) { proceed(g); break }
        // 从下家开始叫价，放弃购买的人排在最后，也可以参与
        openAuction(g, at, seat + 1)
        break
      }
      case 'bid': {
        const a = s.auction!
        if (action.sign) { s.signatures![seat] = false; a.signed = seat }
        a.bid = action.amount
        a.bidder = seat
        a.queue.push(a.queue.shift()!)
        g.events.push({ type: 'bid', seat, amount: action.amount, ...(action.sign ? { sign: true } : {}) })
        note(g, seat, `为${lotAt(a.at).name}出价 ${action.amount} 元`)
        advanceAuction(g)
        break
      }
      case 'pass': s.auction!.queue.shift(); g.events.push({ type: 'pass', seat }); advanceAuction(g); break
      case 'build': {
        const refund = renewalRefund(s, action.at)
        const level = ++s.houses[action.at]!
        if (level === HOTEL) { s.bank.hotels--; s.bank.houses += 4 } else s.bank.houses--
        pay(g, seat, null, lotAt(action.at).house, '盖房')
        if (refund) {
          s.renewal!.paidRound = s.round
          pay(g, null, seat, refund, '街区翻修')
          note(g, seat, `街区翻修返还 ${refund} 元`)
        }
        g.events.push({ type: 'build', seat, at: action.at, level })
        note(g, seat, `在${lotAt(action.at).name}盖了${level === HOTEL ? '酒店' : `第 ${level} 栋房`}`)
        break
      }
      case 'sell': {
        const before = s.houses[action.at]!, after = levelAfterSale(s, action.at)
        if (before === HOTEL) { s.bank.hotels++; s.bank.houses -= after } else s.bank.houses++
        s.houses[action.at] = after
        pay(g, null, seat, ((before - after) * lotAt(action.at).house) / 2, '拆房')
        g.events.push({ type: 'sell', seat, at: action.at, level: after })
        note(g, seat, `拆掉${lotAt(action.at).name}的${before === HOTEL ? '酒店' : '一栋房'}`)
        break
      }
      case 'mortgage': s.mortgaged[action.at] = true; pay(g, null, seat, mortgageValue(action.at), '抵押'); g.events.push({ type: 'mortgage', seat, at: action.at }); note(g, seat, `抵押${lotAt(action.at).name}`); break
      case 'redeem':
        s.mortgaged[action.at] = false
        pay(g, seat, null, redeemCost(action.at), '赎回')
        g.events.push({ type: 'redeem', seat, at: action.at })
        note(g, seat, `赎回${lotAt(action.at).name}`)
        if (s.phase === 'claim') { s.claims = s.claims!.filter((c) => c.at !== action.at); proceed(g) }
        break
      case 'hold': {
        const fee = takeoverFee(s, claimsOf(s, seat))
        s.claims = s.claims!.filter((c) => c.seat !== seat)
        if (p.cash >= fee) { pay(g, seat, null, fee, '抵押利息'); note(g, seat, `接手抵押地，付利息 ${fee} 元`) } else charge(g, seat, null, fee, '抵押利息')
        proceed(g)
        break
      }
      case 'offer': {
        const copy = (b: Bundle): Bundle => ({ lots: [...b.lots], cash: b.cash, pardons: b.pardons })
        s.trade = { from: seat, to: action.to, give: copy(action.give), want: copy(action.want), back: s.phase }
        s.phase = 'trade'
        p.offers++
        g.events.push({ type: 'offer', from: seat, to: action.to })
        note(g, seat, `向 @${action.to} 提出交易`)
        break
      }
      case 'accept': case 'reject': {
        const t = s.trade!
        s.trade = null
        s.phase = t.back
        const from = s.players[t.from]!
        if (action.type === 'accept') {
          transfer(s, t.from, t.to, t.give)
          transfer(s, t.to, t.from, t.want)
          pay(g, t.from, t.to, t.give.cash, '交易')
          pay(g, t.to, t.from, t.want.cash, '交易')
          note(g, seat, `同意了 @${t.from} 的交易`)
          if (s.claims?.length && t.back !== 'debt') { s.back = t.back; proceed(g) }
        } else {
          from.refused = [...from.refused, { to: t.to, want: t.want.lots.join(), round: s.round }].slice(-8)
          note(g, seat, `拒绝了 @${t.from} 的交易`)
        }
        g.events.push({ type: action.type, from: t.from, to: t.to, give: t.give, want: t.want })
        break
      }
      case 'bankrupt': bankrupt(g, seat); break
      case 'end': nextTurn(g); break
    }
    // 筹钱过程中一旦够付就自动结清
    if (s.phase === 'debt' && action.type !== 'offer') proceed(g)
    return { state: s, events: g.events }
  },
  result(s) {
    if (!s.winners) return null
    return { winners: s.winners, scores: s.players.map((p, seat) => (p.out ? 0 : netWorth(s, seat))), reason: s.reason }
  },
  view: (s) => ({ ...s, piles: [[], []] }),
  score: (s, seat) => (s.players[seat]!.out ? '破产' : s.players[seat]!.cash),
  ai: decide,
}
