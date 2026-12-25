/**
 * 炸弹猫 AI，只看自己座位的视图。
 * easy：想到就打，不算概率；normal：按剩余炸弹的概率决定躲不躲，不记位置；
 * hard：记得自己塞回的位置和透视结果，会用攻击把炸弹送给下家，并掂量每一次否决值不值。
 */
import { pick, randInt, shuffle } from '../core/rng'
import type { Difficulty, Seat } from '../core/types'
import { isBomb, isCat, type Kind, kindOf } from './data'
import { bombOdds, type KittensAction, type KittensState, lastActor, nextAlive, pileKinds, type PlayAction, standing, targetsOf } from './rules'

type Rng = () => number

export function decide(s: KittensState, me: Seat, difficulty: Difficulty, rng: Rng): KittensAction {
  if (s.phase === 'nope') return react(s, me, difficulty, rng)
  if (s.phase === 'give') return { type: 'give', card: spare(s, me, difficulty, rng) }
  if (s.phase === 'bury') return { type: 'bury', at: hide(s, difficulty, rng) }
  if (difficulty === 'easy') return careless(s, me, rng)
  return difficulty === 'normal' ? steady(s, me, rng) : master(s, me, rng)
}

// ---------------- 手牌 ----------------

const holds = (s: KittensState, me: Seat, kind: Kind) => s.hands[me]!.filter((c) => kindOf(c) === kind)
const single = (card: number, target: Seat | null = null): PlayAction => (target === null ? { type: 'play', cards: [card] } : { type: 'play', cards: [card], target })
/** 手里同名的牌，张数多的在前。默认只凑猫牌：行动牌多半单张打更值 */
function litters(s: KittensState, me: Seat, usable: (kind: Kind) => boolean = isCat): number[][] {
  const by = new Map<Kind, number[]>()
  for (const c of s.hands[me]!) { const k = kindOf(c); if (usable(k)) by.set(k, [...(by.get(k) ?? []), c]) }
  return [...by.values()].filter((g) => g.length > 1).sort((a, b) => b.length - a.length)
}
/** 一张牌留在手里有多大用 */
const WORTH: Record<Kind, number> = { bomb: 0, defuse: 100, attack: 44, skip: 40, nope: 34, future: 22, shuffle: 20, favor: 12, 'cat-1': 4, 'cat-2': 4, 'cat-3': 4, 'cat-4': 4, 'cat-5': 4 }
/** 拿来点名的三张：猫牌优先；自己没有拆弹时，不太要紧的行动牌也舍得 */
function trio(s: KittensState, me: Seat): number[] | undefined {
  const spend = holds(s, me, 'defuse').length ? isCat : (k: Kind) => WORTH[k] <= WORTH.future
  return litters(s, me, spend).filter((g) => g.length > 2).sort((a, b) => WORTH[kindOf(a[0]!)] - WORTH[kindOf(b[0]!)])[0]?.slice(0, 3)
}
/** 五张不同名换弃牌堆里最有用的一张：每种出一张、从最没用的出起，拆弹不拿来凑；换来的不如付出的就不换 */
function scavenge(s: KittensState, me: Seat): PlayAction | null {
  const want = pileKinds(s).sort((a, b) => WORTH[b] - WORTH[a])[0]
  const kinds = [...new Set(s.hands[me]!.map(kindOf))].filter((k) => k !== 'defuse').sort((a, b) => WORTH[a] - WORTH[b]).slice(0, 5)
  if (!want || kinds.length < 5) return null
  // 已经有拆弹时，再多一张没那么要紧
  const gain = want === 'defuse' && holds(s, me, 'defuse').length ? 60 : WORTH[want]
  return gain > kinds.reduce((sum, k) => sum + WORTH[k], 0) ? { type: 'play', cards: kinds.map((k) => holds(s, me, k)[0]!), want } : null
}
/** 被索取时交出最没用的一张；简单难度随手给 */
function spare(s: KittensState, me: Seat, difficulty: Difficulty, rng: Rng): number {
  const hand = s.hands[me]!
  if (difficulty === 'easy') return pick(rng, hand)
  const worth = (c: number) => { const k = kindOf(c), same = holds(s, me, k).length; return WORTH[k] + (isCat(k) && same > 1 ? same * 7 : 0) + rng() }
  return [...hand].map((c) => [c, worth(c)] as const).sort((a, b) => a[1] - b[1])[0]![0]
}
/** 塞回炸弹：大师算好自己还要摸几张，让炸弹正好轮到下家 */
function hide(s: KittensState, difficulty: Difficulty, rng: Rng): number {
  if (difficulty !== 'hard') return randInt(rng, s.left + 1)
  const mine = s.turns - 1
  return mine > s.left ? s.left : rng() < 0.88 ? mine : Math.min(s.left, mine + 1 + randInt(rng, 2))
}

// ---------------- 轻松 ----------------

function careless(s: KittensState, me: Seat, rng: Rng): KittensAction {
  if (rng() > 0.4) return { type: 'draw' }
  const foes = targetsOf(s, me), usable = s.hands[me]!.filter((c) => !['defuse', 'nope'].includes(kindOf(c)) && !isCat(kindOf(c)) && (kindOf(c) !== 'favor' || foes.length))
  const pairs = foes.length ? litters(s, me, (k) => k !== 'defuse' && k !== 'nope') : [], five = scavenge(s, me)
  if (five && rng() < 0.3) return five
  if (pairs.length && rng() < 0.4) return { type: 'play', cards: pairs[0]!.slice(0, 2), target: pick(rng, foes) }
  if (!usable.length) return { type: 'draw' }
  const card = pick(rng, usable)
  return single(card, kindOf(card) === 'favor' ? pick(rng, foes) : null)
}

// ---------------- 普通 ----------------

/** 刚透视完、还没人摸过牌：这时才用得上看到的内容 */
function justLooked(s: KittensState, me: Seat) {
  for (let i = s.log.length - 1; i >= 0; i--) {
    const e = s.log[i]!
    if (e.type === 'future' && e.seat === me && e.ok) return true
    if (e.type === 'draw' || e.type === 'bury' || (e.type === 'shuffle' && e.ok)) return false
  }
  return false
}
function steady(s: KittensState, me: Seat, rng: Rng): KittensAction {
  const looked = justLooked(s, me), danger = bombOdds(s, looked ? me : null), safe = holds(s, me, 'defuse').length
  const [attack, skip, future, mix, favor] = (['attack', 'skip', 'future', 'shuffle', 'favor'] as const).map((k) => holds(s, me, k)[0])
  const five = scavenge(s, me)
  if (five && !safe && five.want === 'defuse') return five
  if (danger > (safe ? 0.3 : 0.16)) {
    if (!looked && future !== undefined) return single(future)
    if (skip !== undefined) return single(skip)
    if (attack !== undefined) return single(attack)
    if (looked && mix !== undefined) return single(mix)
  }
  if (five && rng() < 0.45) return five
  const foes = targetsOf(s, me)
  if (foes.length && rng() < 0.45) {
    const three = trio(s, me), group = litters(s, me)[0]
    if (three && rng() < 0.6) return { type: 'play', cards: three, target: pick(rng, foes), want: 'defuse' }
    if (group) return { type: 'play', cards: group.slice(0, 2), target: pick(rng, foes) }
    if (favor !== undefined) return single(favor, pick(rng, foes))
  }
  return { type: 'draw' }
}

// ---------------- 大师 ----------------

/** 对手手里还有拆弹的可能：开局人手一张，用掉过就低很多 */
const hasCure = (s: KittensState, seat: Seat) => (s.stats.defused[seat] ? 0.25 : 0.88)
/** 自己知道的，再加上对「刚有人塞回炸弹」的提防：塞的人多半想坑下一个摸牌的人 */
function sense(s: KittensState, me: Seat): number {
  const base = bombOdds(s, me)
  if (s.known[me]![0] !== null && s.known[me]![0] !== undefined) return base
  for (let i = s.log.length - 1; i >= 0; i--) {
    const e = s.log[i]!
    if (e.type === 'draw' || (e.type === 'shuffle' && e.ok)) break
    if (e.type === 'bury') return e.seat === me ? base : Math.max(base, 0.45)
  }
  return base
}
/** 最值得下手的对手：偷到拆弹的机会最大 */
const softest = (s: KittensState, foes: Seat[]) => [...foes].sort((a, b) => hasCure(s, b) / s.counts[b]! - hasCure(s, a) / s.counts[a]!)[0]!

function master(s: KittensState, me: Seat, rng: Rng): KittensAction {
  const danger = sense(s, me), sure = s.known[me]![0] !== undefined && s.known[me]![0] !== null, cures = holds(s, me, 'defuse').length
  const [attack, skip, future, mix, favor] = (['attack', 'skip', 'future', 'shuffle', 'favor'] as const).map((k) => holds(s, me, k)[0])
  // 先打乱：下面都是排序取第一个，打平时不能总落到座位号最小的人（单机里就是玩家）
  const foes = shuffle(rng, targetsOf(s, me)), groups = foes.length ? litters(s, me) : []
  const triple = foes.length ? trio(s, me) : undefined, five = scavenge(s, me)
  /** 摸到炸弹的代价：没有拆弹就是出局，有拆弹也要赔掉一张 */
  const loss = danger * (cures ? 0.3 / cures : 1)
  const demand = (): KittensAction | null => {
    if (!triple) return null
    const target = [...foes].sort((a, b) => hasCure(s, b) - hasCure(s, a) || s.counts[a]! - s.counts[b]!)[0]!
    return { type: 'play', cards: triple, target, want: 'defuse' }
  }
  const grab = (): KittensAction | null => {
    if (triple && !cures) return demand()
    if (groups.length) return { type: 'play', cards: groups.at(-1)!.slice(0, 2), target: softest(s, foes) }
    return favor !== undefined && foes.length ? single(favor, [...foes].sort((a, b) => s.counts[a]! - s.counts[b]!)[0]!) : null
  }
  // 没有拆弹而弃牌堆里有：先拿回来，再考虑别的
  if (five && !cures && five.want === 'defuse') return five
  // 门槛由自对弈调出来：躲得太早会把跳过、攻击浪费在不危险的时候
  if (loss > (s.left > 12 ? 0.26 : 0.2)) {
    // 还没看清又有办法应对：先看
    if (!sure && future !== undefined && (attack ?? skip ?? mix) !== undefined) return single(future)
    // 连续多个回合时，攻击一次全推掉；已知炸弹在最上面，正好送给下家
    if (attack !== undefined && (s.turns > 1 || sure || skip === undefined)) return single(attack)
    if (skip !== undefined) return single(skip)
    if (attack !== undefined) return single(attack)
    if (mix !== undefined && bombOdds(s, null) < danger - 0.1) return single(mix)
    if (!sure && future !== undefined) return single(future)
    if (five) return five
    const more = grab()
    if (more) return more
    return { type: 'draw' }
  }
  // 眼前安全：趁机补牌，优先补拆弹
  if (five) return five
  if (!cures) { const more = grab(); if (more) return more }
  if (triple && rng() < 0.8) return demand()!
  if (groups.length && s.hands[me]!.length > 2) return grab()!
  if (favor !== undefined && foes.length) return single(favor, [...foes].sort((a, b) => s.counts[a]! - s.counts[b]!)[0]!)
  return { type: 'draw' }
}

// ---------------- 否决 ----------------

function react(s: KittensState, me: Seat, difficulty: Difficulty, rng: Rng): KittensAction {
  const p = s.pending!, on = p.nopes.length, cards = holds(s, me, 'nope'), pass: KittensAction = { type: 'pass', on }
  if (!cards.length || lastActor(p) === me) return pass
  const nope: KittensAction = { type: 'nope', card: cards[0]!, on }
  if (difficulty === 'easy') return p.seat !== me && standing(p) && rng() < 0.12 ? nope : pass
  /** 这次行动现在的样子对我有多坏；大于 0 就是想改变它 */
  const harm = standing(p) ? hurts(s, me, difficulty) : -hurts(s, me, difficulty)
  if (difficulty === 'normal') return harm > 0.3 && rng() < 0.6 ? nope : pass
  // 否决牌多就大方一些，只剩一张要留给要命的时候
  return harm > (cards.length > 1 ? 0.06 : 0.12) ? nope : pass
}
/** 行动生效会让我损失多少：1 约等于丢一条命；负数是对我有利 */
function hurts(s: KittensState, me: Seat, difficulty: Difficulty): number {
  const p = s.pending!, cures = holds(s, me, 'defuse').length, hard = difficulty === 'hard'
  const top = hard ? sense(s, me) : bombOdds(s, null), life = cures ? 0.4 / cures : 1, duel = s.alive.filter(Boolean).length === 2
  const heir = nextAlive(s, p.seat)
  if (p.seat === me) {
    // 自己的行动被否决：逃命的牌最要紧
    const mine = hard ? bombOdds(s, me) : top
    if (p.what === 'attack' || p.what === 'skip') return -Math.max(mine, 0.1) * life * (s.turns > 1 ? 1.5 : 1)
    if (p.what === 'shuffle') return mine > 0.5 ? -mine * life : 0
    if (p.what === 'triple' || (p.what === 'five' && p.want === 'defuse')) return cures ? -0.2 : -0.4
    return p.what === 'pair' || p.what === 'five' ? -0.12 : -0.05
  }
  switch (p.what) {
    case 'attack': return heir === me ? Math.min(1, top + bombOdds(s, null) * (s.attacked ? 1 + s.turns : 1)) * life + 0.08 : duel ? 0 : -0.05
    // 他想躲：牌堆顶越危险，把他按回去越划算
    case 'skip': return heir === me && s.turns === 1 ? top * life + top * 0.25 : hard && top > 0.6 ? 0.2 : 0
    case 'favor': return p.target === me ? (s.hands[me]!.every((c) => WORTH[kindOf(c)] > 30) ? 0.35 : 0.05) : 0
    case 'pair': return p.target === me ? (cures ? 0.75 * cures : 0.3) / s.counts[me]! + 0.04 : duel ? 0.05 : 0
    case 'triple': return p.target === me && holds(s, me, p.want!).length ? (p.want === 'defuse' ? 0.9 : 0.15) : 0
    // 挡下来他白赔五张牌
    case 'five': return p.want === 'defuse' ? (duel ? 0.35 : 0.13) : duel ? 0.07 : 0
    case 'shuffle': return hard && s.known[me]!.some((c, i) => c !== null && isBomb(c) && i > 0) ? 0.08 : 0
    case 'future': return duel ? 0.06 : 0
  }
}
