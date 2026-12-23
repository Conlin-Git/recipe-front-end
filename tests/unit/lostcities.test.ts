import { describe, expect, it } from 'vitest'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, GameEvent } from '../../src/games/core/types'
import { tableFrom, unseen } from '../../src/games/lostcities/ai'
import { engine } from '../../src/games/lostcities/engine'
import { explain, summarize } from '../../src/games/lostcities/explain'
import game from '../../src/games/lostcities/index'
import { BONUS, cardAt, cardName, COLORS, DECK_SIZE, HAND, isWager, lineBlock, type LostAction, type LostState, nextStarter, scoreLine, STALL, tableOf, totalOf, valueOf, waitingFor } from '../../src/games/lostcities/rules'
import { Table, TUNED } from '../../src/games/lostcities/sim'
import { playToEnd, seats, start } from './helpers'

const ctx = { rand: 7, now: 1000 }
const ALL = Array.from({ length: DECK_SIZE }, (_, i) => i)
/** 沙漠 0 深海 1 雨林 2 火山 3 雪山 4；数字 0 是押注，copy 区分三张押注 */
const card = cardAt
/** 桌上、手里、牌堆、弃牌堆的全部牌，任何时候都正好是一副 */
const everything = (s: LostState) => [...s.deck, ...s.hands.flat(), ...s.lines.flat(2), ...s.piles.flat()].sort((a, b) => a - b)
/** 摆一个局面：0 号行动。没提到的牌按编号补满手牌，其余全部进牌堆，始终是完整的一副 */
function setup({ hands = [[], []], lines = {}, piles = {}, left, ...extra }: { hands?: number[][]; lines?: Record<string, number[]>; piles?: Record<number, number[]>; left?: number } & Partial<Omit<LostState, 'hands' | 'lines' | 'piles' | 'left'>> = {}): LostState {
  const s = structuredClone(start(engine, 2, {}, 3).state)
  s.lines = [0, 1].map((seat) => COLORS.map((c) => [...(lines[`${seat}-${c}`] ?? [])]))
  s.piles = COLORS.map((c) => [...(piles[c] ?? [])])
  const used = new Set([...hands.flat(), ...s.lines.flat(2), ...s.piles.flat()]), rest = ALL.filter((c) => !used.has(c))
  s.hands = hands.map((h) => [...h, ...rest.splice(0, Math.max(0, HAND - h.length))])
  s.deck = left === undefined ? rest : rest.slice(0, left)
  s.counts = s.hands.map((h) => h.length)
  s.left = s.deck.length
  return { ...s, turn: 0, starter: 0, step: 'play', ...extra }
}
const reject = (s: LostState, seat: number, action: unknown) => engine.validate(s, seat, action as LostAction, ctx)
function act(s: LostState, seat: number, action: LostAction, c = ctx): LostState {
  expect(engine.validate(s, seat, action, c)).toBeNull()
  return engine.reduce(s, seat, action, c).state
}
const toss = (c: number): LostAction => ({ type: 'play', card: c, to: 'pile' })
const lay = (c: number): LostAction => ({ type: 'play', card: c, to: 'line' })
const DECK: LostAction = { type: 'draw', from: 'deck' }

describe('开局与牌', () => {
  it('60 张牌：每色 3 张押注，数字 2–10 各一张', () => {
    expect(DECK_SIZE).toBe(60)
    for (const c of COLORS) {
      const own = ALL.filter((x) => Math.floor(x / 12) === c)
      expect(own.filter(isWager)).toHaveLength(3)
      expect(own.filter((x) => !isWager(x)).map(valueOf)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10])
    }
    expect(new Set(ALL.map(cardName)).size).toBe(5 * 10)
    expect(cardName(card(0, 7))).toBe('沙漠 7')
    expect(cardName(card(4, 0, 2))).toBe('雪山押注')
  })
  it('每人 8 张，牌堆 44 张，两个座位都可能先手', () => {
    const first = new Set<number>()
    for (let seed = 1; seed <= 30; seed++) {
      const { state: s } = start(engine, 2, {}, seed)
      expect(everything(s)).toEqual(ALL)
      expect(s).toMatchObject({ counts: [8, 8], left: 44, step: 'play', round: 1, phase: 'play' })
      expect(engine.active(s)).toEqual([s.turn])
      first.add(s.turn)
    }
    expect(first.size).toBe(2)
  })
  it('局数选项：默认 1 局，其余写法都当 1 局', () => {
    expect(engine.defaultOptions).toEqual({ rounds: 1 })
    expect(start(engine, 2, { rounds: 3 }).state.options.rounds).toBe(3)
    expect(start(engine, 2, { rounds: 7 as never }).state.options.rounds).toBe(1)
  })
})

describe('出牌', () => {
  it('数字必须严格升序，可以跳着放', () => {
    const s = setup({ hands: [[card(0, 5), card(0, 6), card(0, 9)], []], lines: { '0-0': [card(0, 2), card(0, 7)] } })
    expect(reject(s, 0, lay(card(0, 5)))).toBe('沙漠线已经到 7，只能放更大的数字')
    expect(reject(s, 0, lay(card(0, 6)))).toContain('更大')
    expect(act(s, 0, lay(card(0, 9))).lines[0]![0]).toEqual([card(0, 2), card(0, 7), card(0, 9)])
    // 弃掉永远可以
    expect(act(s, 0, toss(card(0, 5))).piles[0]).toEqual([card(0, 5)])
  })
  it('押注卡只能在放数字之前放，可以连放三张', () => {
    let s = setup({ hands: [[card(1, 0, 0), card(1, 0, 1), card(1, 0, 2), card(1, 4), card(2, 0, 0)], []], lines: { '0-2': [card(2, 3)] } })
    expect(reject(s, 0, lay(card(2, 0, 0)))).toBe('雨林线已经放过数字，不能再押注')
    for (const copy of [0, 1, 2]) s = { ...act(s, 0, lay(card(1, 0, copy))), step: 'play' }
    expect(scoreLine(s.lines[0]![1]!)).toMatchObject({ wagers: 3, times: 4, net: -80 })
    expect(act(s, 0, lay(card(1, 4))).lines[0]![1]).toHaveLength(4)
    expect(lineBlock([card(1, 0, 0), card(1, 4)], card(1, 0, 1))).toContain('不能再押注')
  })
  it('一条线归自己：对手的线不受影响，也不能放不在手里的牌', () => {
    const s = setup({ hands: [[card(3, 4)], [card(3, 5)]], lines: { '1-3': [card(3, 9)] } })
    const next = act(s, 0, lay(card(3, 4)))
    expect(next.lines[1]![3]).toEqual([card(3, 9)])
    expect(next.lines[0]![3]).toEqual([card(3, 4)])
    expect(reject(s, 0, lay(card(3, 5)))).toBe('这张牌不在你手里')
  })
  it('先出后摸，顺序不能颠倒，也不能连出两张', () => {
    const s = setup({ hands: [[card(0, 2), card(0, 3)], []] })
    expect(reject(s, 0, DECK)).toBe('先出一张牌，再摸牌')
    expect(reject(s, 1, DECK)).toBe('还没轮到你')
    const mid = act(s, 0, lay(card(0, 2)))
    expect(mid).toMatchObject({ step: 'draw', turn: 0, counts: [7, 8] })
    expect(reject(mid, 0, lay(card(0, 3)))).toContain('该摸牌了')
    expect(act(mid, 0, DECK)).toMatchObject({ step: 'play', turn: 1, counts: [8, 8], left: s.left - 1 })
  })
})

describe('摸牌', () => {
  it('刚弃的不能拿，别的堆可以；隔一回合就可以拿了', () => {
    const s = setup({ hands: [[card(0, 2), card(0, 3)], [card(4, 2), card(4, 3)]], piles: { 1: [card(1, 6)] } })
    let next = act(s, 0, toss(card(0, 2)))
    expect(next.tossed).toBe(0)
    expect(reject(next, 0, { type: 'draw', from: 0 })).toContain('不能拿刚弃的')
    expect(reject(next, 0, { type: 'draw', from: 1 })).toBeNull()
    next = act(next, 0, DECK)
    expect(next.tossed).toBeNull()
    // 对手没动这一堆，下一次轮到自己就能拿回来
    next = act(act(next, 1, toss(card(4, 2))), 1, DECK)
    next = act(next, 0, toss(next.hands[0]!.find((c) => c !== card(0, 2) && Math.floor(c / 12) !== 0)!))
    expect(reject(next, 0, { type: 'draw', from: 0 })).toBeNull()
    next = act(next, 0, { type: 'draw', from: 0 })
    expect(next.hands[0]).toContain(card(0, 2))
    expect(next.piles[0]).toEqual([])
  })
  it('刚弃的那堆下面还有牌也不能拿；对手可以马上拿走', () => {
    const s = setup({ hands: [[card(2, 5)], []], piles: { 2: [card(2, 9)] } })
    const mid = act(s, 0, toss(card(2, 5)))
    expect(reject(mid, 0, { type: 'draw', from: 2 })).toContain('不能拿刚弃的')
    const foe = act(act(mid, 0, DECK), 1, toss(mid.hands[1]!.find((c) => Math.floor(c / 12) !== 2)!))
    const got = act(foe, 1, { type: 'draw', from: 2 })
    expect(got.hands[1]).toContain(card(2, 5))
    expect(got.piles[2]).toEqual([card(2, 9)])
  })
  it('放上探险线后，任意一堆的顶牌都能拿', () => {
    const s = setup({ hands: [[card(3, 5)], []], piles: { 3: [card(3, 2), card(3, 8)] } })
    const next = act(act(s, 0, lay(card(3, 5))), 0, { type: 'draw', from: 3 })
    expect(next.hands[0]).toContain(card(3, 8))
    expect(next.known[0]).toEqual([card(3, 8)])
    expect(next.left).toBe(s.left)
  })
  it('弃牌堆全空时只能摸牌堆', () => {
    const mid = act(setup({ hands: [[card(0, 4)], []] }), 0, lay(card(0, 4)))
    for (const from of COLORS) expect(reject(mid, 0, { type: 'draw', from })).toContain('弃牌堆是空的')
    expect(reject(mid, 0, DECK)).toBeNull()
    // 只有刚弃的那一张时也一样
    const own = act(setup({ hands: [[card(0, 4)], []] }), 0, toss(card(0, 4)))
    expect(COLORS.every((from) => reject(own, 0, { type: 'draw', from }) !== null)).toBe(true)
    expect(reject(own, 0, DECK)).toBeNull()
  })
  it('摸走牌堆最后一张，这一局立即结束', () => {
    const s = setup({ hands: [[card(0, 4)], []], piles: { 1: [card(1, 3)] }, left: 1 })
    const mid = act(s, 0, lay(card(0, 4)))
    // 拿弃牌堆不消耗牌堆，不会结束
    expect(act(mid, 0, { type: 'draw', from: 1 })).toMatchObject({ phase: 'play', turn: 1, left: 1 })
    const { state, events } = engine.reduce(mid, 0, DECK, ctx)
    expect(state).toMatchObject({ phase: 'over', left: 0, counts: [8, 8] })
    expect(engine.active(state)).toEqual([])
    expect(engine.result(state)).toMatchObject({ winners: [1], scores: [-16, 0] })
    expect(events.map((e) => e.type)).toEqual(['draw', 'round'])
    expect(reject(state, 1, DECK)).toBe('对局已经结束')
  })
  it('双方一直弃牌又拿弃牌，到上限后必须摸牌堆；有人推进就重新数', () => {
    const s = setup({ hands: [[card(0, 4)], []], piles: { 1: [card(1, 3)] }, stall: STALL })
    const own = act(s, 0, toss(card(0, 4)))
    expect(reject(own, 0, { type: 'draw', from: 1 })).toContain('要从牌堆摸')
    expect(act(own, 0, DECK).stall).toBe(0)
    expect(act(act(s, 0, lay(card(0, 4))), 0, { type: 'draw', from: 1 }).stall).toBe(1)
  })
})

describe('计分', () => {
  const line = (wagers: number, ...values: number[]) => [...Array.from({ length: wagers }, (_, i) => card(0, 0, i)), ...values.map((v) => card(0, v))]
  it.each([
    ['没开线', line(0), 0],
    ['只有一张 2', line(0, 2), -18],
    ['恰好 20', line(0, 2, 8, 10), 0],
    ['恰好 20，三张押注也是 0', line(3, 2, 8, 10), 0],
    ['0 张押注', line(0, 5, 9, 10), 4],
    ['1 张押注', line(1, 5, 9, 10), 8],
    ['2 张押注', line(2, 5, 9, 10), 12],
    ['3 张押注', line(3, 5, 9, 10), 16],
    ['负分也乘倍', line(2, 4, 6), -30],
    ['只有押注', line(3), -80],
    ['7 张没有奖励', line(0, 2, 3, 4, 5, 6, 7, 8), 15],
    ['8 张加 20', line(0, 2, 3, 4, 5, 6, 7, 8, 9), 24 + 20],
    ['8 张含押注，奖励不乘倍', line(2, 2, 3, 4, 5, 6, 7), 7 * 3 + 20],
    ['8 张但数字不够，负分乘倍后再加 20', line(3, 2, 3, 4, 5, 6), 0 + 20],
    ['整条线放满', line(3, 2, 3, 4, 5, 6, 7, 8, 9, 10), 34 * 4 + 20],
  ])('%s', (_, cards, net) => {
    const s = scoreLine(cards)
    expect(s.net).toBe(net)
    expect(s.base + s.bonus).toBe(net)
    expect(s.bonus).toBe(cards.length >= 8 ? BONUS : 0)
  })
  it('玩家条分数是各线净分之和，出牌后立即更新', () => {
    const s = setup({ hands: [[card(0, 9)], []], lines: { '0-0': line(1, 3), '0-1': [card(1, 10)], '1-4': [card(4, 6), card(4, 7), card(4, 8)] } })
    expect([engine.score!(s, 0), engine.score!(s, 1)]).toEqual([-34 - 10, 1])
    expect(engine.score!(act(s, 0, lay(card(0, 9))), 0)).toBe(-16 - 10)
  })
  it('平局给两个胜者', () => {
    const s = setup({ hands: [[card(0, 4)], []], lines: { '0-1': [card(1, 9)], '1-2': [card(2, 9)] }, left: 1 })
    const over = act(act(s, 0, toss(card(0, 4))), 0, DECK)
    expect(engine.result(over)).toMatchObject({ winners: [0, 1], scores: [-11, -11] })
    expect(engine.result(over)!.reason).toContain('双方都是')
  })
  it('事件标出开线、翻正与满八', () => {
    const play = (s: LostState, c: number) => engine.reduce(s, 0, lay(c), ctx).events[0]!
    expect(play(setup({ hands: [[card(0, 4)], []] }), card(0, 4))).toMatchObject({ opened: true, turned: false, full: false })
    expect(play(setup({ hands: [[card(0, 10)], []], lines: { '0-0': line(1, 4, 7) } }), card(0, 10))).toMatchObject({ opened: false, turned: true, full: false })
    expect(play(setup({ hands: [[card(0, 9)], []], lines: { '0-0': line(0, 2, 3, 4, 5, 6, 7, 8) } }), card(0, 9))).toMatchObject({ turned: false, full: true })
  })
})

describe('多局累计', () => {
  /** 三局制里把当前一局打到最后一摸之前，再摸完 */
  const finish = (s: LostState, own: number[], theirs: number[], now = 1000) => {
    const set = setup({ hands: [[card(0, 2)], []], lines: { '0-1': own, '1-2': theirs }, left: 1, options: { rounds: 3 }, history: s.history, round: s.round, starter: s.starter, humans: s.humans })
    return act(act(set, 0, toss(card(0, 2))), 0, DECK, { rand: 5, now })
  }
  const plus = [card(1, 6), card(1, 7), card(1, 8)], minus = [card(2, 10)]
  it('一局结束先等确认，下一局由得分高者先手，得分累计', () => {
    let s = finish(start(engine, 2, { rounds: 3 }).state, plus, minus)
    expect(s).toMatchObject({ phase: 'rest', round: 1 })
    expect(engine.result(s)).toBeNull()
    expect(s.history.map((r) => r.scores)).toEqual([[1, -10]])
    expect(engine.active(s)).toEqual([0, 1])
    expect(reject(s, 0, lay(0))).toContain('先开始下一局')
    s = act(s, 1, { type: 'ready' })
    expect(engine.active(s)).toEqual([0])
    expect(reject(s, 1, { type: 'ready' })).toContain('等对方')
    s = act(s, 0, { type: 'ready' })
    expect(s).toMatchObject({ phase: 'play', round: 2, turn: 0, starter: 0, left: 44, counts: [8, 8], known: [[], []] })
    expect(everything(s)).toEqual(ALL)
    expect([totalOf(s, 0), totalOf(s, 1)]).toEqual([1, -10])
    // 第二局对手分高：第三局对手先手
    s = finish(s, [card(1, 9)], [card(2, 9), card(2, 10), card(2, 8)])
    expect(s.history.map((r) => r.scores)).toEqual([[1, -10], [-11, 7]])
    expect(nextStarter(s)).toBe(1)
    s = act(act(s, 0, { type: 'ready' }), 1, { type: 'ready' })
    expect(s).toMatchObject({ round: 3, turn: 1, starter: 1 })
    s = finish(s, plus, minus)
    expect(engine.result(s)).toMatchObject({ winners: [0], scores: [-9, -13] })
    const { breakdown } = summarize(s)
    expect(breakdown!.filter((r) => r.plain).map((r) => r.values)).toEqual([[1, -10], [-11, 7], [1, -10]])
  })
  it('得分相同就换另一个人先手', () => {
    for (const starter of [0, 1]) {
      const s = finish({ ...start(engine, 2, { rounds: 3 }).state, starter }, [card(1, 9)], [card(2, 9)])
      expect(nextStarter(s)).toBe(1 - starter)
    }
  })
  it('只等真人确认：对 AI 时不限时；两个真人到点自动继续', () => {
    const online = finish(start(engine, 2, { rounds: 3 }).state, plus, minus, 5000)
    expect(online.restUntil).toBe(25_000)
    expect(engine.deadline!(online)).toMatchObject({ at: 25_000, action: { type: 'next' } })
    expect(engine.validate(online, 0, { type: 'next' }, { rand: 1, now: 9000 })).toContain('时间')
    expect(engine.validate(online, 0, { type: 'next' }, { rand: 1, now: 25_000 })).toBeNull()
    expect(engine.reduce(online, 0, { type: 'next' }, { rand: 1, now: 25_000 }).state).toMatchObject({ round: 2, phase: 'play' })
    const solo = finish({ ...start(engine, 2, { rounds: 3 }).state, humans: [true, false] }, plus, minus)
    expect(solo.restUntil).toBe(0)
    expect(engine.deadline!(solo)).toBeNull()
    expect(waitingFor(solo)).toEqual([0])
    expect(act(solo, 0, { type: 'ready' })).toMatchObject({ round: 2 })
  })
})

describe('隐藏信息', () => {
  it('对手手牌只给张数，牌堆只给剩余张数；公开拿走的牌标出来，打出后移除', () => {
    let s = setup({ hands: [[card(0, 4)], [card(1, 5)]], piles: { 1: [card(1, 8)] } })
    s = act(act(s, 0, lay(card(0, 4))), 0, { type: 'draw', from: 1 })
    const foe = engine.view!(s, 1)
    expect(foe.hands[0]).toEqual([])
    expect(foe.deck).toEqual([])
    expect(foe).toMatchObject({ counts: [8, 8], left: s.left, known: [[card(1, 8)], []] })
    expect(engine.view!(s, null).hands).toEqual([[], []])
    s = act(act(s, 1, toss(card(1, 5))), 1, DECK)
    expect(act(s, 0, lay(card(1, 8))).known[0]).toEqual([])
    expect(act(s, 0, toss(card(1, 8))).known[0]).toEqual([])
  })
  it('自对弈全程：视图和事件里都没有别人看不到的牌', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const rng = rngFrom(seed * 31)
      let s = start(engine, 2, { rounds: 3 }, seed).state
      while (!engine.result(s)) {
        const seat = engine.active(s)[0]!, action = engine.ai(engine.view!(s, seat), seat, 'easy', rng), before = s
        const { state, events } = engine.reduce(s, seat, action, { rand: Math.floor(rng() * 2 ** 32), now: 1 })
        s = state
        if (s.phase === 'play') expect(everything(s)).toEqual(ALL)
        for (const viewer of [0, 1, null]) {
          const view = engine.view!(s, viewer)
          expect(view.deck).toEqual([])
          expect(view.hands.map((h) => h.length)).toEqual([0, 1].map((i) => (i === viewer ? s.counts[i] : 0)))
          // 视图里出现的牌，除了自己的手牌，都必须在桌上或被看着拿走
          const open = new Set([...s.lines.flat(2), ...s.piles.flat(), ...s.known.flat(), ...(viewer === null ? [] : s.hands[viewer]!), s.last?.card])
          for (const c of [...view.known.flat(), ...view.lines.flat(2), ...view.piles.flat(), ...view.hands.flat()]) expect(open.has(c)).toBe(true)
          for (const e of engine.viewEvents!(events, viewer, s) as GameEvent[]) {
            if (e.type === 'draw' && e.from === 'deck' && e.seat !== viewer) expect(e.card).toBeNull()
            else if (e.type === 'draw') expect(e.card).toBe((events.find((x) => x.type === 'draw') as GameEvent).card)
          }
        }
        if (action.type === 'draw' && action.from !== 'deck') expect([...s.known[seat]!, ...before.known[seat]!]).toContain(before.piles[action.from]!.at(-1))
      }
    }
  })
  it('AI 推演只用视图里的信息：没见过的牌正好是对手暗牌加牌堆', () => {
    const s = act(act(setup({ hands: [[card(0, 4)], []], piles: { 1: [card(1, 8)] } }), 0, lay(card(0, 4))), 0, { type: 'draw', from: 1 })
    const view = engine.view!(s, 1)
    expect(unseen(view, 1).sort((a, b) => a - b)).toEqual([...s.deck, ...s.hands[0]!.filter((c) => c !== card(1, 8))].sort((a, b) => a - b))
    expect(tableFrom(view, 1).hand[0 * 5 + 1]).toBe(1 << (card(1, 8) % 12))
  })
})

describe('畸形动作', () => {
  it('都返回中文原因，不抛错', () => {
    const s = setup({ hands: [[card(0, 4)], []], piles: { 1: [card(1, 3)] } }), mid = act(s, 0, lay(card(0, 4)))
    const rest = { ...s, phase: 'rest' as const, history: [{ nets: [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]], bonus: [0, 0], scores: [0, 0] }] }
    const odd = [null, undefined, 1, 'play', [], {}, { type: null }, { type: 'play' }, { type: 'play', card: null, to: 'line' }, { type: 'play', card: 1.5, to: 'line' }, { type: 'play', card: '4', to: 'pile' }, { type: 'play', card: -1, to: 'pile' }, { type: 'play', card: 60, to: 'pile' }, { type: 'play', card: [card(0, 4)], to: 'line' }, { type: 'play', card: card(0, 4) }, { type: 'play', card: card(0, 4), to: 'foe' }, { type: 'draw' }, { type: 'draw', from: null }, { type: 'draw', from: 5 }, { type: 'draw', from: -1 }, { type: 'draw', from: 0.5 }, { type: 'draw', from: '1' }, { type: 'draw', from: [1] }, { type: 'draw', from: NaN }, { type: 'ready' }, { type: 'next' }, { type: 'constructor' }]
    for (const state of [s, mid]) for (const action of odd) expect(reject(state, 0, action), JSON.stringify(action)).toMatch(/[一-龥]/)
    for (const action of odd.filter((a) => (a as { type?: string } | null)?.type !== 'ready')) expect(reject(rest, 0, action), JSON.stringify(action)).toMatch(/[一-龥]/)
    for (const seat of [-1, 2, 0.5, NaN, null, '0'] as never[]) expect(engine.validate(s, seat, DECK, ctx)).toMatch(/[一-龥]/)
  })
})

describe('AI', () => {
  it.each(['easy', 'normal'] as Difficulty[])('%s 自对弈能结束，牌数始终守恒', (difficulty) => {
    const finals = playToEnd(engine, 2, { seeds: 12, difficulty, check: (s) => { if (s.phase === 'play') expect(everything(s)).toEqual(ALL) } })
    for (const s of finals) expect(engine.result(s)!.scores).toEqual([0, 1].map((seat) => tableOf(s, seat)))
  })
  it('hard 与三局制自对弈能结束', () => {
    playToEnd(engine, 2, { seeds: 1, difficulty: 'hard' })
    for (const s of playToEnd(engine, 2, { seeds: 4, options: { rounds: 3 } })) expect(s.history).toHaveLength(3)
  })
  function duel(a: Difficulty, b: Difficulty, games: number) {
    let wins = 0, gap = 0
    for (let g = 0; g < games; g++) {
      const rng = rngFrom(g * 7919 + 13), flip = g % 2
      let s = engine.init(seats(2), (g >> 1) + 1, { rounds: 1 }, 0)
      while (!engine.result(s)) {
        const seat = engine.active(s)[0]!
        s = engine.reduce(s, seat, engine.ai(engine.view!(s, seat), seat, (seat ^ flip) === 0 ? a : b, rng), { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
      }
      const lead = totalOf(s, flip) - totalOf(s, 1 - flip)
      gap += lead / games
      wins += (lead > 0 ? 1 : lead === 0 ? 0.5 : 0) / games
    }
    return { wins, gap }
  }
  it('标准明显强于轻松', () => {
    const { wins, gap } = duel('normal', 'easy', 200)
    expect(wins).toBeGreaterThan(0.75)
    expect(gap).toBeGreaterThan(20)
  })
  // 大师每步要推演几千局，这里只打几局守住底线；固定种子，结果每次都一样
  it('大师明显强于轻松，也强于标准', () => {
    const casual = duel('hard', 'easy', 4), steady = duel('hard', 'normal', 4)
    expect(casual.wins).toBeGreaterThanOrEqual(0.75)
    expect(casual.gap).toBeGreaterThan(30)
    expect(steady.gap).toBeGreaterThan(0)
  }, 30_000)
  it('大师单步不超过 300 毫秒', () => {
    const s = start(engine, 2, {}, 8).state, view = engine.view!(s, s.turn)
    const spent = [1, 2, 3].map((seed) => { const at = performance.now(); engine.ai(view, s.turn, 'hard', rngFrom(seed)); return performance.now() - at })
    expect(Math.min(...spent)).toBeLessThan(300)
  })
  it('不开亏损线，也不把对手急需的牌弃出去', () => {
    // 手里雪山只有一张 2，其余能接着放；对手火山押了注，等着大数字
    const s = setup({ hands: [[card(4, 2), card(0, 5), card(0, 6), card(0, 8), card(3, 10), card(3, 9), card(1, 2), card(2, 2)], []], lines: { '0-0': [card(0, 4)], '1-3': [card(3, 0, 0), card(3, 0, 1), card(3, 7)] }, left: 20 })
    for (const difficulty of ['normal', 'hard'] as const) for (let seed = 1; seed <= 4; seed++) {
      const a = engine.ai(engine.view!(s, 0), 0, difficulty, rngFrom(seed)) as Extract<LostAction, { type: 'play' }>
      expect(a.type).toBe('play')
      if (a.to === 'line') expect(Math.floor(a.card / 12)).toBe(0)
      else expect(Math.floor(a.card / 12)).not.toBe(3)
    }
  })
  it('牌堆快空时控制节奏：领先就摸完牌堆，手里还有大牌没放就拿弃牌拖一手', () => {
    const hand = [card(0, 8), card(0, 9), card(0, 10), card(4, 2), card(4, 3), card(4, 4), card(4, 5)]
    const at = (left: number, theirs: number[]) => setup({ hands: [hand, []], lines: { '0-0': [card(0, 5), card(0, 7)], '1-1': theirs }, piles: { 2: [card(2, 2)], 3: [card(3, 2)] }, left, step: 'draw', last: null })
    // 剩 2 张：摸牌堆的话对手摸走最后一张就结束；拿弃牌还能再轮到自己
    const behind = at(2, [card(1, 7), card(1, 8), card(1, 9)]), ahead = at(1, [card(1, 0, 0), card(1, 2)])
    for (let seed = 1; seed <= 3; seed++) {
      expect(engine.ai(engine.view!(behind, 0), 0, 'hard', rngFrom(seed))).toMatchObject({ type: 'draw', from: expect.any(Number) })
      expect(engine.ai(engine.view!(ahead, 0), 0, 'hard', rngFrom(seed))).toEqual(DECK)
    }
  })
  it('推演用的牌局与规则引擎算分一致', () => {
    for (const s of playToEnd(engine, 2, { seeds: 6, seedFrom: 40 })) {
      const t = tableFrom({ ...s, phase: 'play' }, 0)
      expect([t.score(0), t.score(1)]).toEqual([tableOf(s, 0), tableOf(s, 1)])
      expect(t).toBeInstanceOf(Table)
      expect(TUNED.open).toBeGreaterThan(0)
    }
  })
})

describe('解说与结算', () => {
  const clean = (text: string | undefined) => { if (text !== undefined) { expect(text).not.toMatch(/undefined|NaN|null|\[object/); expect(text.length).toBeGreaterThan(1) } }
  it('自对弈的每个动作都有解说，完整状态和三种视角都不报错', () => {
    const seen = new Set<string>()
    for (let seed = 1; seed <= 8; seed++) {
      const rng = rngFrom(seed * 17)
      let s = start(engine, 2, { rounds: seed % 2 ? 3 : 1 }, seed).state
      while (!engine.result(s)) {
        const seat = engine.active(s)[0]!, action = engine.ai(engine.view!(s, seat), seat, seed % 2 ? 'easy' : 'normal', rng)
        for (const state of [s, ...[0, 1, null].map((v) => engine.view!(s, v))]) {
          const e = explain(state, seat, action)
          clean(e.text)
          clean(e.why)
          expect(e.targets!.length).toBeGreaterThan(0)
          for (const t of e.targets!) clean(String(t))
        }
        seen.add(action.type === 'play' ? action.to : action.type === 'draw' ? (action.from === 'deck' ? 'deck' : 'take') : action.type)
        s = engine.reduce(s, seat, action, { rand: Math.floor(rng() * 2 ** 32), now: 1 }).state
      }
    }
    expect([...seen].sort()).toEqual(['deck', 'line', 'pile', 'ready', 'take'])
    clean(explain(start(engine, 2).state, 0, { type: 'next' }).text)
  })
  it.each([1, 3] as const)('%i 局：五条线加满八奖励，相加等于总分', (rounds) => {
    for (const difficulty of ['easy', 'normal'] as const) for (const s of playToEnd(engine, 2, { seeds: 6, difficulty, options: { rounds } })) {
      const rows = summarize(s).breakdown!, own = rows.filter((r) => !r.plain)
      expect(own.map((r) => r.label)).toEqual(['沙漠线', '深海线', '雨林线', '火山线', '雪山线', '满八奖励'])
      expect([0, 1].map((seat) => own.reduce((n, r) => n + r.values[seat]!, 0))).toEqual(engine.result(s)!.scores)
      expect(rows.filter((r) => r.plain)).toHaveLength(rounds > 1 ? rounds : 0)
    }
  })
  it('模块登记完整', () => {
    expect(game).toMatchObject({ hint: true, undo: true, secrets: true })
    expect(game.guide.tour).toHaveLength(3)
    expect(game.guide.flow).toHaveLength(3)
    expect(game.options[0]!.choices!.map((c) => c.value)).toEqual([1, 3])
  })
})
