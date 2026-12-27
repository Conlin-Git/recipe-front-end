/**
 * 印加宝藏 AI：只用公开信息。牌堆里还剩哪些牌可以推出来，但不知道顺序。
 * 轻松凭感觉；普通算一步得失；大师估计同行的人会怎么走，把本轮模拟很多遍，比较两种选择的胜算。
 */
import { shuffle } from '../core/rng'
import type { Difficulty, Seat } from '../core/types'
import { bridgeSupply, canPouch, gemsLeft, insiders, relicPrize, relicsLeft, relicsTaken, relicValue, risk, ROUNDS, seatsOf, totalOf, unseen, type Card, type IncanAction, type IncanState } from './rules'

/** 权衡一步得失要用的数字 */
interface Spot {
  hand: number
  /** 路上残留的宝石 */
  rest: number
  /** 洞里几个人，包括自己 */
  inside: number
  chance: number
  /** 牌堆里还有几颗宝石、几张牌 */
  gems: number
  cards: number
  /** 独自回营能带走的遗物分 */
  prize: number
}
/** 性格：ahead 多看重后面的牌，rest / prize 多看重留着以后再拿的残留和遗物，base / nerve 决定觉得别人有多想走，flock 是哪怕没危险也觉得别人会走的份 */
interface Style { ahead: number; rest: number; prize: number; base: number; nerve: number; flock: number }
const STEADY: Style = { ahead: 1.6, rest: 0.5, prize: 0.35, base: 0.5, nerve: 14, flock: 0 }
/** 普通档的两套数字由自对弈调出。5 人起每张牌分不了几颗、残留却多，不把「别人也惦记残留」算进去，几个普通会一起早早回营，反而输给轻松 */
const BOLD: Style = { ahead: 2.8, rest: 1, prize: 0.8, base: 1, nerve: 9, flock: 0 }
const CROWD: Style = { ahead: 2.8, rest: 1, prize: 0.2, base: 0.5, nerve: 14, flock: 0.3 }
/** 普通档拿不准时的摇摆幅度 */
const NOISE = 8

/**
 * 继续比回营多赚多少，负数表示该回去。
 * 回营：手上的宝石，加上分到的残留，独自回去还能拿遗物。继续：没塌方才留得住手上的，再加上后面的期望。
 */
function edge(p: Spot, style: Style): number {
  // 同行的人各有多大可能这一步就回营：越危险、手上越多越想走
  const shy = Math.min(0.85, style.flock + p.chance * (style.base + p.hand / style.nerve)), mates = p.inside - 1
  const home = p.hand + p.rest / (1 + mates * shy) + p.prize * (1 - shy) ** mates
  const stayers = 1 + mates * (1 - shy)
  const ahead = (p.cards ? p.gems / p.cards : 0) / stayers
  return (1 - p.chance) * (p.hand + ahead * style.ahead + (p.rest / (stayers + 1)) * style.rest + p.prize * style.prize) - home
}

/** 把「领先几分」换成胜算：剩的轮数越多，眼前的差距越不要紧 */
const odds = (lead: number, rounds: number) => (rounds ? 1 / (1 + Math.exp(-lead / (7 * Math.sqrt(rounds)))) : lead > 0 ? 1 : lead < 0 ? 0 : 0.5)

/** 按给定牌序把本轮走完：我这一步选 first，之后按 STEADY 权衡；别人有的攒够一个数就走，有的也会权衡。5 人起同行的人按普通档的习惯推，不然算不准他们几时走，反而输给普通。返回我的胜算 */
function rollout(s: IncanState, me: Seat, first: IncanAction['type'], deck: readonly Card[], greed: readonly number[], totals: readonly number[], rng: () => number): number {
  const inside = [...s.inside], hand = [...s.hand], bank = [...totals]
  const warned = new Set(s.path.flatMap((t) => (t.kind === 'trap' ? [t.trap] : [])))
  const count: Record<string, number> = {}
  const crowd = totals.length > 4
  let gems = 0
  for (const c of deck) if (c.kind === 'gem') gems += c.value; else if (c.kind === 'trap') count[c.trap] = (count[c.trap] ?? 0) + 1
  let bad = [...warned].reduce((n, t) => n + (count[t] ?? 0), 0)
  let bridge = bridgeSupply(s)
  let rest = gemsLeft(s.path), relics = relicsLeft(s.path), taken = relicsTaken(s), prize = relicPrize(s)
  for (let at = 0; ; at++) {
    const who = inside.flatMap((x, seat) => (x ? [seat] : [])), cards = deck.length - at, chance = cards ? bad / cards : 1
    const back = who.filter((seat) => {
      if (seat === me && !at) return first === 'back'
      if (seat !== me && greed[seat]) return hand[seat]! >= greed[seat]! || rng() < chance * 0.6
      return edge({ hand: hand[seat]!, rest, inside: who.length, chance, gems, cards, prize }, crowd && seat !== me ? CROWD : STEADY) + (seat === me ? 0 : (rng() - 0.5) * (crowd ? NOISE : 6)) < 0
    })
    if (back.length) {
      const bonus = cards && back.length === 2 ? bridge : 0
      const each = bonus || Math.floor(rest / back.length)
      if (bonus) bridge = 0
      else rest -= each * back.length
      for (const seat of back) { bank[seat]! += hand[seat]! + each; inside[seat] = false }
      if (back.length === 1) { bank[back[0]!]! += prize; taken += relics; relics = prize = 0 }
    }
    const left = who.length - back.length
    if (!left || !cards) break
    const card = deck[at]!
    if (card.kind === 'gem') {
      const each = Math.floor(card.value / left)
      gems -= card.value
      rest += card.value % left
      inside.forEach((x, seat) => { if (x) hand[seat]! += each })
    } else if (card.kind === 'relic') prize += relicValue(s, card.id, taken + ++relics)
    else if (warned.has(card.trap)) break
    else { warned.add(card.trap); count[card.trap]!--; bad += count[card.trap]! }
  }
  let best = -Infinity, sum = 0
  bank.forEach((v, seat) => { if (seat !== me) { best = Math.max(best, v); sum += v } })
  // 主要看能不能压过第一名；再掺一点平均领先，差距太大时也不乱走
  return odds(bank[me]! - best, ROUNDS - s.round) + (bank[me]! - sum / (bank.length - 1)) * 0.004
}

const SAMPLES = 200
function decideRoute(s: IncanState, seat: Seat, difficulty: Difficulty, rng: () => number): IncanAction {
  const cards = unseen(s), { chance, threats } = risk(s)
  const p: Spot = { hand: s.hand[seat]!, rest: gemsLeft(s.path), inside: insiders(s).length, chance, gems: cards.reduce((n, c) => n + (c.kind === 'gem' ? c.value : 0), 0), cards: s.deckLeft, prize: relicPrize(s) }
  // 手上和路上都没有东西：回去也是空手，不如往前走
  if (!p.hand && !p.rest && !p.prize) return { type: 'go' }
  // 暗分时不能把其他人的占位零值当作实际存款。按每人每轮约 3.5 颗的基准估算。
  const expected = Math.round((s.round - 1) * 3.5)
  const totals = seatsOf(s).map(i => totalOf(s, i) + (i !== seat && !s.options.openCamp ? expected : 0))
  if (difficulty === 'easy') {
    // 攒够一个随便想的数就走，见到的陷阱种类多了会害怕，但不会去算概率
    return { type: p.hand >= 2 + rng() * 16 || rng() < threats.length * 0.16 ? 'back' : 'go' }
  }
  if (difficulty === 'normal') {
    // 最后一轮看名次：现在回去还追不上第一就再赌一把，已经领先就稳一点
    const lead = totals[seat]! + p.hand - Math.max(...totals.filter((_, i) => i !== seat))
    // 暗分只能估计领先者。以留出的 500 局四人自对弈校准，领先营地平均每轮约 7 颗。
    const margin = s.options.openCamp || totals.length > 4 ? lead : lead - expected
    const mood = s.round < ROUNDS ? 0 : margin < 0 ? 2.5 : -1
    return { type: edge(p, totals.length > 4 ? CROWD : BOLD) + mood + (rng() - 0.5) * NOISE >= 0 ? 'go' : 'back' }
  }
  let diff = 0
  for (let i = 0; i < SAMPLES; i++) {
    // 两种选择用同一副牌序、同一批对手比较，减少运气带来的误差
    const deck = shuffle(rng, cards), greed = s.inside.map(() => (totals.length < 5 && rng() < 0.7 ? 3 + rng() * 18 : 0))
    diff += rollout(s, seat, 'go', deck, greed, totals, rng) - rollout(s, seat, 'back', deck, greed, totals, rng)
  }
  return { type: diff >= 0 ? 'go' : 'back' }
}

export function decide(s: IncanState, seat: Seat, difficulty: Difficulty, rng: () => number): IncanAction {
  const route = decideRoute(s, seat, difficulty, rng)
  if (route.type === 'go' && canPouch(s, seat) && risk(s).chance >= 0.15) return { type: 'pouch' }
  return route
}
