/** 引擎：校验、克隆、脱敏。规则本身在 rules.ts，AI 在 ai.ts。 */
import { rngFrom } from '../core/rng'
import type { GameEngine, GameEvent, Seat } from '../core/types'
import { pickProblem, revealed, seal, submit, waiting } from '../shared/simultaneous'
import { think } from './ai'
import { birdOf, COLS, EGG_COST, HAND, TRAY } from './data'
import {
  apply, clone, drawable, fits, offers, owed, perchAt, perches, playProblem, roomOf, sameFaces, settleOpening, setup, sum, tally,
  type WingAction, type WingOptions, type WingState,
} from './rules'

const isInt = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
const isList = (v: unknown, min: number, max: number): v is number[] => Array.isArray(v) && v.every((x) => isInt(x, min, max))
const unique = (v: number[]) => new Set(v).size === v.length
const BAD = '动作格式不正确'

export function validate(s: WingState, seat: Seat, action: WingAction): string | null {
  // 联机时动作来自别人的浏览器，当成任意数据来检查
  const a = action as unknown as Record<string, unknown> | null
  if (!a || typeof a !== 'object' || typeof a.type !== 'string') return BAD
  const side = s.sides[seat]
  if (!side) return '座位不存在'
  if (s.phase === 'over') return '对局已经结束'
  if (s.phase === 'open') {
    if (a.type !== 'keep') return '先选好开局留下的鸟卡和食物'
    const problem = pickProblem(s.picks, seat)
    if (problem) return problem
    if (!isList(a.birds, 1, 999) || !isList(a.foods, 0, 4) || !unique(a.birds) || !unique(a.foods)) return BAD
    if (!a.birds.every((c) => side.hand.includes(c))) return '只能留下发给你的鸟卡'
    if (a.birds.length + a.foods.length !== HAND) return `鸟卡和食物一共留 ${HAND} 件，现在是 ${a.birds.length + a.foods.length} 件`
    return typeof a.bonus === 'number' && side.offer.includes(a.bonus) ? null : '从发给你的两张奖励卡里选一张'
  }
  const w = s.wait
  if (seat !== (w?.seat ?? s.turn)) return '还没轮到你'
  if (a.type === 'play') {
    if (w && w.kind !== 'again') return '先完成眼前的选择'
    if (!isInt(a.row, 0, 2) || !isInt(a.card, 1, 999) || !isList(a.food, 0, 99) || a.food.length !== 5 || !isList(a.eggs, 0, 14)) return BAD
    if (!side.hand.includes(a.card)) return '这张鸟卡不在你手里'
    if (w?.kind === 'again' && a.row !== w.row) return '这只鸟只能打到刚才那一排'
    const problem = playProblem(side, a.card, a.row)
    if (problem) return `${birdOf(a.card).name}打不出：${problem}`
    if (a.food.some((n, f) => n > side.food[f]!)) return '没有这么多食物'
    const left = owed(birdOf(a.card).cost, a.food)
    if (left > 0) return `食物还没付够，差 ${left} 个`
    if (left < 0) return '食物付多了'
    if (a.supply !== undefined) {
      if (s.supplyRow !== a.row) return '这一排没有补给标记'
      if (!isInt(a.supply, 0, 4) || side.food[a.supply]! <= a.food[a.supply]!) return '付费后没有这份食物可以储存'
    }
    const need = EGG_COST[side.rows[a.row]!.length]!
    if (a.eggs.length !== need) return `需要付 ${need} 颗蛋`
    for (const slot of a.eggs) if ((perchAt(side, slot)?.eggs ?? 0) < a.eggs.filter((x) => x === slot).length) return '那只鸟上没有这么多蛋'
    return null
  }
  if (a.type === 'act') {
    if (w) return '先完成眼前的选择'
    if (!isInt(a.row, 0, 2) || !isList(a.skip, 0, COLS - 1) || !unique(a.skip)) return BAD
    const row = side.rows[a.row]!
    if (a.reverseEgg !== undefined) {
      if (!side.flights) return '没有逆风起飞次数'
      if (!isInt(a.reverseEgg, 0, 14) || Math.floor(a.reverseEgg / COLS) !== a.row || !perchAt(side, a.reverseEgg)?.eggs) return '请先从本排弃一颗蛋'
    }
    if (a.skip.some((col) => !row[col] || birdOf(row[col]!.card).tint !== 'brown')) return '那里没有可以跳过的技能'
    if (a.reverseEgg === undefined && a.row === 1 && !perches(side).some((p) => roomOf(p) > 0) && !row.some((p) => birdOf(p.card).tint === 'brown')) return perches(side).length ? '所有鸟的窝都满了' : '还没有鸟可以下蛋，先打出一只'
    return null
  }
  if (!w) return '先从四种行动里选一种'
  switch (a.type) {
    case 'pass': return w.kind === 'drop' ? '必须弃掉一张手牌' : w.kind === 'bonus' ? '必须留下一张奖励卡' : null
    case 'reroll': return w.kind !== 'dice' ? '现在不能重掷' : sameFaces(s) ? null : '骰塔里的骰子全都一样时才能重掷'
    case 'dice': {
      if (w.kind !== 'dice') return '现在不能拿骰子'
      const take = a.take as Array<{ die: unknown; food: unknown }>
      if (!Array.isArray(take) || !take.length || !take.every((t) => t && typeof t === 'object' && isInt(t.die, 0, 4) && isInt(t.food, 0, 4))) return BAD
      if (take.length > w.left) return `最多再拿 ${w.left} 个`
      if (!unique(take.map((t) => t.die as number))) return '同一颗骰子只能拿一次'
      for (const t of take) {
        const face = s.tower[t.die as number]
        if (face === undefined) return '骰塔里没有这颗骰子'
        if (!offers(face, null).includes(t.food as number)) return '这颗骰子不是这种食物'
        if (!offers(face, w.only).includes(t.food as number)) return '这个技能拿不了这种食物'
      }
      return null
    }
    case 'food': return w.kind !== 'food' ? '现在不能选食物' : isInt(a.food, 0, 4) && w.from.includes(a.food) ? null : '不能选这种食物'
    case 'eggs': {
      if (w.kind !== 'eggs') return '现在不能下蛋'
      if (!isList(a.at, 0, 14) || !a.at.length) return BAD
      if (a.at.length > w.left) return `最多下 ${w.left} 颗蛋`
      for (const slot of a.at) {
        const p = perchAt(side, slot)
        if (!p) return '那里没有鸟'
        if (!fits(birdOf(p.card), w.nest)) return `${birdOf(p.card).name}的巢型不符合`
        if (roomOf(p) < a.at.filter((x) => x === slot).length) return `${birdOf(p.card).name}的窝放不下了`
      }
      return null
    }
    case 'card':
      if (w.kind !== 'cards') return '现在不能抽卡'
      if (!isInt(a.from, 0, TRAY)) return BAD
      return a.from === TRAY ? (drawable(s) ? null : '牌堆已经空了') : s.tray[a.from] ? null : '这个位置没有明牌'
    case 'cards':
      if (w.kind !== 'tuck' && w.kind !== 'drop') return '现在不用选手牌'
      if (!isList(a.cards, 1, 999) || !unique(a.cards)) return BAD
      if (!a.cards.every((c) => side.hand.includes(c))) return '这张鸟卡不在你手里'
      return w.kind === 'drop' ? (a.cards.length === w.left ? null : `需要弃 ${w.left} 张`) : a.cards.length >= 1 && a.cards.length <= w.left ? null : `选 1–${w.left} 张垫下去`
    case 'spend': return w.kind !== 'spend' ? '现在不用弃蛋' : isInt(a.at, 0, 14) && perchAt(side, a.at)?.eggs ? null : '那里没有蛋'
    case 'use': return w.kind === 'use' ? null : '现在没有要确认的技能'
    case 'echo': return w.kind !== 'echo' ? '现在不能重复技能' : isInt(a.col, 0, COLS - 1) && w.cols.includes(a.col) ? null : '这只鸟的技能不能重复'
    case 'bonus': return w.kind !== 'bonus' ? '现在不用选奖励卡' : isInt(a.card, 1, 99) && side.offer.includes(a.card) ? null : '从抽到的奖励卡里选一张'
    default: return BAD
  }
}

export const engine: GameEngine<WingState, WingAction, WingOptions> = {
  defaultOptions: { goals: 'rank' },
  init: (players, seed, options) => setup(players.length, {
    goals: options.goals === 'average' || options.goals === 'count' ? options.goals : 'rank',
    ...(options.extVersion === 1 && options.xFlockSupply === true ? { xFlockSupply: true } : {}),
    ...(options.extVersion === 1 && (options.xReverseFlight === 1 || options.xReverseFlight === 2) ? { xReverseFlight: options.xReverseFlight } : {}),
  }, rngFrom(seed)),
  active: (s) => (s.phase === 'over' ? [] : s.phase === 'open' ? waiting(s.picks) : [s.wait?.seat ?? s.turn]),
  validate,
  reduce(state, seat, a, ctx) {
    const s = clone(state), events: GameEvent[] = []
    if (a.type === 'keep') {
      s.picks = submit(s.picks, seat, { birds: a.birds, foods: a.foods, bonus: a.bonus })
      events.push({ type: 'ready', seat })
      if (revealed(s.picks)) settleOpening(s, events)
    } else apply(s, seat, a, rngFrom(ctx.rand), events)
    return { state: s, events }
  },
  result(s) {
    if (s.phase !== 'over') return null
    const scores = s.sides.map((p) => tally(p).total), food = s.sides.map((p) => sum(p.food)), top = Math.max(...scores)
    const tied = scores.flatMap((v, i) => (v === top ? [i] : [])), most = Math.max(...tied.map((i) => food[i]!)), winners = tied.filter((i) => food[i] === most)
    return { winners, scores, reason: tied.length === 1 ? `${top} 分，栖息地最热闹` : winners.length === 1 ? `同为 ${top} 分，剩余食物更多（${most} 个）` : `同为 ${top} 分，剩余食物也一样多，并列获胜` }
  },
  ai: think,
  view(s, seat) {
    // 终局翻开所有人的手牌与奖励卡，牌堆顺序始终不给
    const open = s.phase === 'over', blank = (list: number[]) => list.map(() => 0)
    return {
      ...s, deck: blank(s.deck), discard: blank(s.discard), bonusDeck: blank(s.bonusDeck), picks: seal(s.picks, seat),
      sides: s.sides.map((p, i) => (i === seat || open ? p : { ...p, hand: blank(p.hand), bonus: blank(p.bonus), offer: blank(p.offer) })),
    }
  },
  viewEvents: (events, seat) => events.map((e) => (e.type === 'draw' && e.from === TRAY && e.seat !== seat ? { ...e, cards: (e.cards as number[]).map(() => 0) } : e)),
  /** 场上看得见的分；奖励卡是秘密，终局才计入 */
  score: (s, seat) => { const t = tally(s.sides[seat]!); return s.phase === 'over' ? t.total : t.total - t.bonus },
}
