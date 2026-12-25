// @vitest-environment jsdom
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { createApp, h, shallowReactive } from 'vue'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, GameEvent } from '../../src/games/core/types'
import { gameById } from '../../src/games/catalog'
import { infer, unseen } from '../../src/games/loveletter/belief'
import { COPIES, DECK, goalOf } from '../../src/games/loveletter/data'
import { engine } from '../../src/games/loveletter/engine'
import { explain, outcome, summarize } from '../../src/games/loveletter/explain'
import game from '../../src/games/loveletter/index'
import { type LoveAction, type LoveState, play, REST_MS, targetsOf, waitingFor } from '../../src/games/loveletter/rules'
import { playToEnd, seats, start } from './helpers'

vi.hoisted(() => { Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), ResizeObserver: class { observe() {} unobserve() {} disconnect() {} } }) })
vi.mock('../../src/design-system/sound', () => ({ play: () => {}, vibrate: () => {} }))

const ctx = { rand: 7, now: 1000 }
/** 摆一个局面：0 号行动、手里两张，其他人各一张；deck 末尾先摸，没指定的牌都算暗弃之外的废牌 */
function setup(hands: number[][], { deck = [1, 1, 1], aside = 8, ...extra }: Partial<LoveState> = {}): LoveState {
  const s = start(engine, hands.length, {}, 3).state
  return {
    ...s, deck, left: deck.length, aside, buried: true, open: [], turn: 0, log: [],
    players: hands.map((hand) => ({ hand: [...hand], count: hand.length, out: false, safe: false, pile: [] })), ...extra,
  }
}
const reject = (s: LoveState, seat: number, action: unknown) => engine.validate(s, seat, action as LoveAction, ctx)
function act(s: LoveState, seat: number, action: LoveAction, c = ctx) {
  expect(engine.validate(s, seat, action, c)).toBeNull()
  return engine.reduce(s, seat, action, c)
}
const hands = (s: LoveState) => s.players.map((p) => p.hand)
/** 一局里在场的全部牌，任何时候都应该正好 16 张 */
const everything = (s: LoveState) => [...s.deck, ...(s.aside === null ? [] : [s.aside]), ...s.open, ...s.players.flatMap((p) => [...p.hand, ...p.pile.map((d) => d.card)])].sort()
const VIEWS = (n: number) => [...Array.from({ length: n }, (_, i) => i), null]

describe('开局', () => {
  it('16 张牌，各角色张数正确', () => {
    expect(DECK).toHaveLength(16)
    expect(COPIES).toEqual([0, 5, 2, 2, 2, 2, 1, 1, 1])
  })
  it.each([2, 3, 4])('%i 人：暗弃 1 张，两人局再明弃 3 张，每人 1 张，先手已摸第 2 张', (n) => {
    const first = new Set<number>()
    for (let seed = 1; seed <= 40; seed++) {
      const { state: s } = start(engine, n, {}, seed)
      expect(everything(s)).toEqual([...DECK].sort())
      expect(s.aside).not.toBeNull()
      expect(s.open).toHaveLength(n === 2 ? 3 : 0)
      expect(s.players.map((p) => p.count)).toEqual(Array.from({ length: n }, (_, i) => (i === s.turn ? 2 : 1)))
      expect(s.left).toBe(16 - 1 - s.open.length - n - 1)
      first.add(s.turn)
    }
    expect(first.size).toBe(n)
  })
  it('目标徽章随人数与快速局变化', () => {
    expect([2, 3, 4].map((n) => goalOf(n, false))).toEqual([7, 5, 4])
    expect([2, 3, 4].map((n) => goalOf(n, true))).toEqual([4, 3, 2])
    expect(engine.defaultOptions.fast).toBe(true)
    expect(start(engine, 2, { fast: false }).state.goal).toBe(7)
  })
})

describe('人数', () => {
  it('16 张牌只开 2–4 人局，说明里也不再提 5–6 人', () => {
    expect(gameById('loveletter')!.players).toEqual([2, 4])
    expect(game.soloSeats).toEqual([2, 3, 4])
    expect(JSON.stringify([game.rules, game.options, game.guide])).not.toMatch(/[56] 人/)
  })
  it.each([5, 6])('更新前开的 %i 人局还能打完，三档 AI 不出非法动作', (n) => {
    for (const difficulty of ['easy', 'normal', 'hard'] as Difficulty[]) for (const s of playToEnd(engine, n, { seeds: difficulty === 'hard' ? 1 : 3, seedFrom: n, difficulty, check: (now) => expect(everything(now)).toEqual([...DECK].sort()) })) expect(engine.result(s)!.winners.length).toBeGreaterThan(0)
    for (const fast of [true, false]) expect(start(engine, n, { fast }).state.goal).toBe(goalOf(4, fast))
  })
})

describe('出牌效果', () => {
  it('卫兵：猜中出局并亮牌，没猜中无事；不能猜卫兵', () => {
    const s = setup([[1, 4], [5], [2]])
    expect(reject(s, 0, { type: 'play', card: 1, target: 1, guess: 1 })).toBe('不能猜卫兵')
    expect(reject(s, 0, { type: 'play', card: 1, target: 1 })).toContain('角色')
    expect(reject(s, 0, { type: 'play', card: 1, guess: 5 })).toBe('选一名对手')
    const hit = act(s, 0, { type: 'play', card: 1, target: 1, guess: 5 }).state
    expect(hit.players[1]).toMatchObject({ out: true, hand: [], count: 0, pile: [{ card: 5, how: 'out' }] })
    expect(hit).toMatchObject({ turn: 2, kills: [1, 0, 0] })
    const miss = act(s, 0, { type: 'play', card: 1, target: 1, guess: 8 }).state
    expect(miss.players[1]).toMatchObject({ out: false, hand: [5, 1] })
    expect(miss).toMatchObject({ turn: 1, kills: [0, 0, 0] })
  })
  it('神父：只有本人知道看到了什么，被看的人知道自己被看过', () => {
    const { state, events } = act(setup([[2, 4], [7], [6]]), 0, { type: 'play', card: 2, target: 1 })
    expect(state.known[0]![1]).toBe(7)
    expect(engine.view!(state, 0).known[0]![1]).toBe(7)
    for (const seat of [1, 2, null]) {
      expect(engine.view!(state, seat).known[0]![1]).toBe(seat === 1 ? 7 : null)
      expect(engine.viewEvents!(events, seat, state).find((e) => e.type === 'peek')).toMatchObject({ seat: 0, target: 1, card: null })
    }
    expect(engine.viewEvents!(events, 0, state).find((e) => e.type === 'peek')!.card).toBe(7)
    expect(engine.view!(state, 1).shown[1]).toEqual([0])
    expect(engine.view!(state, 2).shown).toEqual([[], [], []])
  })
  it('知道的牌：对方打出别的仍有效，打出那张就失效', () => {
    const s = setup([[2, 4], [7], [6]], { deck: [1, 1, 3] })
    const seen = act(s, 0, { type: 'play', card: 2, target: 1 }).state
    expect(hands(seen)[1]).toEqual([7, 3])
    const keep = act({ ...seen, players: seen.players.map((p, i) => (i === 1 ? { ...p, hand: [7, 1] } : p)) }, 1, { type: 'play', card: 1, target: 2, guess: 2 }).state
    expect(keep.known[0]![1]).toBe(7)
    expect(act(seen, 1, { type: 'play', card: 7 }).state.known[0]![1]).toBeNull()
  })
  it('男爵：小的出局；平手都没事，双方互相知道', () => {
    const win = act(setup([[3, 6], [5], [2]]), 0, { type: 'play', card: 3, target: 1 })
    expect(win.state.players.map((p) => p.out)).toEqual([false, true, false])
    const lose = act(setup([[3, 2], [5], [2]]), 0, { type: 'play', card: 3, target: 1 })
    expect(lose.state.players.map((p) => p.out)).toEqual([true, false, false])
    expect(lose.state.kills).toEqual([0, 1, 0])
    const tie = act(setup([[3, 2], [2], [5]]), 0, { type: 'play', card: 3, target: 1 })
    expect(tie.state.players.every((p) => !p.out)).toBe(true)
    expect(tie.state.log[0]).toMatchObject({ card: 3, target: 1, loser: null })
    expect([tie.state.known[0]![1], tie.state.known[1]![0]]).toEqual([2, 2])
    // 旁观的第三个人：打平时一张都看不到，分出胜负时只看得到输家的
    const duel = (r: typeof tie, seat: number | null) => engine.viewEvents!(r.events, seat, r.state).find((e) => e.type === 'duel')
    expect(duel(tie, 2)).toMatchObject({ mine: null, theirs: null })
    expect(duel(win, 2)).toMatchObject({ mine: null, theirs: 5 })
    expect(duel(win, null)).toMatchObject({ mine: null, theirs: 5 })
    expect(duel(win, 1)).toMatchObject({ mine: 6, theirs: 5 })
  })
  it('侍女：不能被选中，到自己下个回合开始时解除', () => {
    let s = act(setup([[4, 7], [1], [2]], { deck: [1, 1, 3, 1, 2] }), 0, { type: 'play', card: 4 }).state
    expect(s.players[0]!.safe).toBe(true)
    expect(hands(s)[1]).toEqual([1, 2])
    expect(reject(s, 1, { type: 'play', card: 1, target: 0, guess: 7 })).toContain('侍女')
    s = act(s, 1, { type: 'play', card: 1, target: 2, guess: 8 }).state
    expect(reject(s, 2, { type: 'play', card: 2, target: 0 })).toContain('侍女')
    s = act(s, 2, { type: 'play', card: 1, target: 1, guess: 8 }).state
    expect(s).toMatchObject({ turn: 0 })
    expect(s.players[0]!.safe).toBe(false)
    expect(targetsOf(s, 1, 1)).toContain(0)
  })
  it('所有人被保护：卫兵、神父、男爵、国王无效果，王子必须对自己用', () => {
    for (const card of [1, 2, 3, 6]) {
      const s = setup([[card, 8], [5], [4]])
      s.players[1]!.safe = s.players[2]!.safe = true
      expect(reject(s, 0, { type: 'play', card, target: 1, guess: 5 })).toContain('保护')
      const { state, events } = act(s, 0, { type: 'play', card })
      expect(events.map((e) => e.type)).toEqual(['play', 'fizzle', 'draw'])
      expect(state.players.every((p) => !p.out)).toBe(true)
      expect(hands(state)[0]).toEqual([8])
      expect(state.log[0]).toMatchObject({ card, target: null, guess: null })
    }
    const s = setup([[5, 2], [7], [4]])
    s.players[1]!.safe = s.players[2]!.safe = true
    expect(reject(s, 0, { type: 'play', card: 5 })).toContain('选一名玩家')
    expect(reject(s, 0, { type: 'play', card: 5, target: 1 })).toContain('保护')
    const self = act({ ...s, deck: [1, 1, 6] }, 0, { type: 'play', card: 5, target: 0 }).state
    expect(self.players[0]).toMatchObject({ hand: [6], pile: [{ card: 5, how: 'play' }, { card: 2, how: 'drop' }] })
  })
  it('王子：弃牌重摸；弃掉公主出局且不再摸', () => {
    const s = setup([[5, 2], [8], [4]], { deck: [1, 1, 6] })
    const out = act(s, 0, { type: 'play', card: 5, target: 1 }).state
    expect(out.players[1]).toMatchObject({ out: true, hand: [], pile: [{ card: 8, how: 'drop' }] })
    expect(out).toMatchObject({ left: 2, turn: 2, kills: [1, 0, 0] })
    const swap = act(s, 0, { type: 'play', card: 5, target: 2 }).state
    expect(swap.players[2]).toMatchObject({ hand: [6], out: false, pile: [{ card: 4, how: 'drop' }] })
    // 只剩王子和公主又没有别的目标：对自己用等于出局
    const alone = setup([[5, 8], [7], [4]])
    alone.players[1]!.safe = alone.players[2]!.safe = true
    expect(act(alone, 0, { type: 'play', card: 5, target: 0 }).state.players[0]!.out).toBe(true)
  })
  it('牌堆空时王子让人摸走暗弃的那张，之后按手牌比大小', () => {
    const s = setup([[5, 2], [6], [4]], { deck: [], aside: 7 })
    const { state, events } = act(s, 0, { type: 'play', card: 5, target: 2 })
    expect(state).toMatchObject({ aside: null, buried: false, phase: 'rest' })
    expect(hands(state)).toEqual([[2], [6], [7]])
    expect(state.recap).toMatchObject({ winners: [2], how: 'high', hands: [2, 6, 7] })
    expect(engine.viewEvents!(events, 0, state).find((e) => e.type === 'draw')).toMatchObject({ seat: 2, from: 'aside', card: null })
  })
  it('国王：交换手牌，双方知道对方的牌，旁人知道的牌跟着换主人', () => {
    const s = setup([[6, 2], [7], [4]])
    s.known[2]![1] = 7
    s.shown[1] = [2]
    const { state, events } = act(s, 0, { type: 'play', card: 6, target: 1 })
    expect(hands(state).map((h) => h[0])).toEqual([7, 2, 4])
    expect(state.known[0]).toEqual([null, 2, null])
    expect(state.known[1]![0]).toBe(7)
    expect(state.known[2]).toEqual([7, null, null])
    expect(engine.viewEvents!(events, 2, state).find((e) => e.type === 'swap')).toMatchObject({ gave: null, got: null })
    expect(engine.viewEvents!(events, 1, state).find((e) => e.type === 'swap')).toMatchObject({ gave: 2, got: 7 })
  })
  it('国王换牌后，看过那张牌的第三人也跟过去：新主人知道谁知道他的牌', () => {
    // 2 号看过 0 号的男爵，3 号看过 1 号的女伯爵；0 号和 1 号交换
    const s = setup([[6, 3], [7], [2], [1]])
    s.known[2]![0] = 3
    s.shown[0] = [2]
    s.known[3]![1] = 7
    s.shown[1] = [3]
    const { state } = act(s, 0, { type: 'play', card: 6, target: 1 })
    expect(state.shown[0]!.sort()).toEqual([1, 3])
    expect(state.shown[1]!.sort()).toEqual([0, 2])
    const zero = engine.view!(state, 0), one = engine.view!(state, 1)
    expect([zero.known[1]![0], zero.known[3]![0], zero.known[2]![0]]).toEqual([7, 7, null])
    expect([one.known[0]![1], one.known[2]![1], one.known[3]![1]]).toEqual([3, 3, null])
    // 只有本人看得到谁看过自己的牌
    for (const who of [2, 3, null]) expect(engine.view!(state, who).shown).toEqual([[], [], [], []])
    // 换牌的两个人不会算成看过自己
    const both = setup([[6, 3], [7], [2]])
    both.known[0]![1] = 7; both.shown[1] = [0]; both.known[1]![0] = 3; both.shown[0] = [1]
    expect(act(both, 0, { type: 'play', card: 6, target: 1 }).state.shown).toEqual([[1], [0], []])
  })
  it('女伯爵：和国王或王子同手时必须打出，否则可打可不打', () => {
    for (const other of [5, 6]) {
      const s = setup([[other, 7], [2], [4]])
      expect(reject(s, 0, { type: 'play', card: other, target: 1 })).toContain('必须打出女伯爵')
      expect(hands(act(s, 0, { type: 'play', card: 7 }).state)[0]).toEqual([other])
    }
    const free = setup([[1, 7], [2], [4]])
    expect(reject(free, 0, { type: 'play', card: 1, target: 1, guess: 2 })).toBeNull()
    expect(reject(free, 0, { type: 'play', card: 7 })).toBeNull()
  })
  it('公主：打出立刻出局，剩下的手牌也亮出来', () => {
    const s = act(setup([[8, 1], [2], [4]]), 0, { type: 'play', card: 8 }).state
    expect(s.players[0]).toMatchObject({ out: true, pile: [{ card: 8, how: 'play' }, { card: 1, how: 'out' }] })
    expect(s).toMatchObject({ kills: [0, 0, 0], turn: 1 })
  })
})

describe('一局结束', () => {
  it('只剩一人：得一枚徽章，手牌不用亮', () => {
    const s = act(setup([[1, 4], [5]]), 0, { type: 'play', card: 1, target: 1, guess: 5 }).state
    expect(s).toMatchObject({ phase: 'rest', badges: [1, 0], recap: { winners: [0], how: 'last', hands: [null, null] } })
    expect(engine.view!(s, 1).players[0]!.hand).toEqual([])
  })
  it('轮到摸牌时牌堆已空：比点数', () => {
    const s = act(setup([[4, 2], [5], [7]], { deck: [] }), 0, { type: 'play', card: 4 }).state
    expect(s).toMatchObject({ phase: 'rest', badges: [0, 0, 1], recap: { winners: [2], how: 'high', hands: [2, 5, 7] } })
  })
  it('点数相同比弃牌和，再相同都得', () => {
    const base = setup([[4, 5], [5], [2]], { deck: [] })
    const pile = (card: number) => [{ card, how: 'play' as const }]
    const sum = act({ ...base, players: base.players.map((p, i) => ({ ...p, pile: [[], pile(3), pile(7)][i]! })) }, 0, { type: 'play', card: 4 }).state
    expect(sum.recap).toEqual({ winners: [0], how: 'sum', hands: [5, 5, 2], sums: [4, 3, 7] })
    const tie = act({ ...base, players: base.players.map((p, i) => ({ ...p, pile: [[], pile(4), []][i]! })) }, 0, { type: 'play', card: 4 }).state
    expect(tie.recap).toMatchObject({ winners: [0, 1], how: 'tie' })
    expect(tie.badges).toEqual([1, 1, 0])
  })
  it('同时集齐：并列赢得整场', () => {
    const s = setup([[4, 5], [5], [2], [1]], { deck: [], badges: [1, 1, 1, 0] })
    s.players[1]!.pile = [{ card: 4, how: 'play' }]
    const end = act(s, 0, { type: 'play', card: 4 }).state
    expect(end).toMatchObject({ phase: 'over', winners: [0, 1], badges: [2, 2, 1, 0] })
    expect(engine.result(end)).toMatchObject({ winners: [0, 1], scores: [2, 2, 1, 0] })
    expect(engine.active(end)).toEqual([])
    expect(reject(end, 0, { type: 'ready' })).toContain('结束')
  })
  it('没到目标不结束整场；上一局胜者先手，保护和记录清空', () => {
    let s = act(setup([[4, 2], [5], [7]], { deck: [], badges: [0, 0, 1] }), 0, { type: 'play', card: 4 }).state
    expect(engine.result(s)).toBeNull()
    for (const seat of [0, 1]) s = act(s, seat, { type: 'ready' }).state
    expect(s.phase).toBe('rest')
    expect(engine.active(s)).toEqual([2])
    expect(reject(s, 0, { type: 'ready' })).toContain('等其他人')
    s = act(s, 2, { type: 'ready' }).state
    expect(s).toMatchObject({ phase: 'play', round: 2, turn: 2, log: [], recap: null, badges: [0, 0, 2] })
    expect(everything(s)).toEqual([...DECK].sort())
    expect(s.players.every((p) => !p.out && !p.safe && !p.pile.length)).toBe(true)
  })
})

describe('局间不会卡住', () => {
  const kinds = (list: Array<'human' | 'ai'>) => engine.init(list.map((kind, seat) => ({ seat, name: `P${seat}`, kind })), 5, { fast: true }, 0)
  const finish = (s: LoveState) => { const c = structuredClone(s); c.turn = 0; c.players.forEach((p, i) => { p.hand = [[4, 2], [5], [7]][i]!; p.count = p.hand.length }); c.deck = []; c.left = 0; return act(c, 0, { type: 'play', card: 4 }).state }
  it('多位真人：都确认就继续，否则到点自动继续', () => {
    const s = finish(kinds(['human', 'human', 'ai']))
    expect(engine.active(s)).toEqual([0, 1])
    const due = engine.deadline!(s)!
    expect(due).toMatchObject({ at: ctx.now + REST_MS, action: { type: 'next' } })
    expect(engine.validate(s, due.seat, due.action, { rand: 1, now: ctx.now + 3000 })).not.toBeNull()
    const next = act(s, due.seat, due.action, { rand: 1, now: due.at }).state
    expect(next).toMatchObject({ phase: 'play', round: 2, turn: 2 })
    expect(engine.deadline!(next)).toBeNull()
    expect(engine.validate(next, 0, { type: 'next' }, { rand: 1, now: 1e9 })).not.toBeNull()
  })
  it('只有一位真人：不限时，由他继续；全是 AI：由先手继续', () => {
    const solo = finish(kinds(['human', 'ai', 'ai']))
    expect(engine.active(solo)).toEqual([0])
    expect(engine.deadline!(solo)).toBeNull()
    expect(act(solo, 0, { type: 'ready' }).state.round).toBe(2)
    const bots = finish(kinds(['ai', 'ai', 'ai']))
    expect(waitingFor(bots)).toEqual([2])
    expect(act(bots, 2, engine.ai(engine.view!(bots, 2), 2, 'normal', rngFrom(1))).state.round).toBe(2)
  })
})

describe('校验', () => {
  it('畸形动作返回中文原因，不抛错', () => {
    const s = setup([[1, 5], [4], [2]]), over = { ...s, phase: 'over' as const }
    const rest = act(setup([[4, 2], [5], [7]], { deck: [] }), 0, { type: 'play', card: 4 }).state
    const junk: unknown[] = [null, undefined, 1, 'play', [], {}, { type: 'x' }, { type: 'play' }, { type: 'play', card: null }, { type: 'play', card: 1.5 }, { type: 'play', card: 9 }, { type: 'play', card: '1', target: 1, guess: 2 },
      { type: 'play', card: 1, target: -1, guess: 2 }, { type: 'play', card: 1, target: 9, guess: 2 }, { type: 'play', card: 1, target: 0.5, guess: 2 }, { type: 'play', card: 1, target: '1', guess: 2 }, { type: 'play', card: 1, target: 0, guess: 2 },
      { type: 'play', card: 1, target: 1, guess: 0 }, { type: 'play', card: 1, target: 1, guess: 9 }, { type: 'play', card: 1, target: 1, guess: '5' }, { type: 'play', card: 1, target: 1, guess: [5] }, { type: 'play', card: 5, target: 1, guess: 3 }, { type: 'play', card: [1], target: {}, guess: {} }]
    for (const state of [s, over, rest]) for (const action of junk) expect(reject(state, 0, action), JSON.stringify(action)).toMatch(/[\u4e00-\u9fa5]/)
    for (const seat of [-1, 3, 0.5, NaN]) expect(reject(s, seat, { type: 'play', card: 1, target: 1, guess: 5 })).toBe('座位不对')
    expect(reject(s, 1, { type: 'play', card: 4 })).toBe('还没轮到你')
    expect(reject(s, 0, { type: 'ready' })).not.toBeNull()
    expect(reject(setup([[4, 1], [4], [2]]), 0, { type: 'play', card: 4, target: 1 })).toContain('不需要')
  })
  it('不能选已经出局的人，出局的人不能行动', () => {
    const s = act(setup([[1, 4], [5], [2], [3]]), 0, { type: 'play', card: 1, target: 1, guess: 5 }).state
    expect(reject(s, 2, { type: 'play', card: 1, target: 1, guess: 5 })).toContain('出局')
    expect(reject(s, 1, { type: 'play', card: 5, target: 2 })).toContain('出局')
  })
})

describe('隐藏信息', () => {
  /** seat 从自己的手牌、公开信息和亲眼见过的牌以外，不该得到任何牌面 */
  function inspect(s: LoveState, seat: number | null) {
    const v = engine.view!(s, seat)
    expect(v.deck).toEqual([])
    expect(v.aside).toBeNull()
    expect(v.left).toBe(s.deck.length)
    v.players.forEach((p, i) => { expect(p.count).toBe(s.players[i]!.hand.length); if (i !== seat) expect(p.hand).toEqual([]) })
    v.known.forEach((row, a) => row.forEach((card, b) => { if (card !== null) expect(a === seat || (b === seat && s.shown[b]!.includes(a))).toBe(true) }))
    v.shown.forEach((list, i) => { if (i !== seat) expect(list).toEqual([]) })
    if (seat === null) expect(v.known.flat().every((c) => c === null)).toBe(true)
  }
  const secretEvent = (e: GameEvent, seat: number | null) => {
    if (e.type === 'draw' || e.type === 'peek') expect(e.card === null).toBe(e.seat !== seat)
    if (e.type === 'swap' && e.seat !== seat && e.target !== seat) expect([e.gave, e.got]).toEqual([null, null])
    if (e.type === 'duel' && e.seat !== seat && e.target !== seat) expect([e.loser === e.seat ? null : e.mine, e.loser === e.target ? null : e.theirs]).toEqual([null, null])
  }
  it('自对弈每一步，对每个座位和观战者都不泄露；知道的牌始终属实', () => {
    for (const n of [2, 3, 4]) {
      const rng = rngFrom(n * 31)
      let s = start(engine, n, { fast: false }, n).state
      for (let i = 0; !engine.result(s); i++) {
        const seat = engine.active(s)[0]!
        const r = act(s, seat, engine.ai(engine.view!(s, seat), seat, 'normal', rng), { rand: Math.floor(rng() * 2 ** 32), now: i })
        for (const who of VIEWS(n)) { inspect(r.state, who); engine.viewEvents!(r.events, who, r.state).forEach((e) => secretEvent(e, who)) }
        r.state.known.forEach((row) => row.forEach((c, b) => { if (c !== null) expect(hands(r.state)[b]).toContain(c) }))
        expect(everything(r.state)).toEqual([...DECK].sort())
        s = r.state
      }
    }
  })
  it('隐藏的牌换一种摆法，别人看到的完全一样', () => {
    const a = setup([[2, 4], [7], [6]], { deck: [1, 3, 5], aside: 8 }), b = setup([[2, 4], [7], [3]], { deck: [5, 1, 6], aside: 1 })
    b.known = a.known
    for (const [seat, action] of [[1, { type: 'play', card: 2, target: 2 }], [null, { type: 'play', card: 2, target: 1 }]] as Array<[number | null, LoveAction]>) {
      // 1 号的摸牌本来就不同：只比较他摸牌之前的事件，以及除他手牌以外的视图
      const look = (s: LoveState) => { const r = act(s, 0, action); const v = engine.view!(r.state, seat); return JSON.stringify([{ ...v, players: v.players.map((p) => ({ ...p, hand: [] })) }, engine.viewEvents!(r.events, seat, r.state).filter((e) => e.type !== 'draw')]) }
      expect(look(a)).toBe(look(b))
    }
  })
})

describe('推理', () => {
  it('没露面的牌：减去弃牌、明弃和自己的手牌', () => {
    const s = setup([[1, 8], [5], [2]], { open: [1, 1, 4] })
    s.players[1]!.pile = [{ card: 5, how: 'play' }]
    expect(unseen(s, 0)).toEqual([0, 2, 2, 2, 1, 1, 1, 1, 0])
    expect(unseen(engine.view!(s, null), null)).toEqual([0, 3, 2, 2, 1, 1, 1, 1, 1])
  })
  it('猜错的牌、比输留下的下限、打出女伯爵的含义都会用上', () => {
    const at = (s: LoveState, me = 0) => infer(engine.view!(s, me), me).odds
    const miss = act(setup([[1, 4], [5], [2]], { deck: [1, 1, 1, 1] }), 0, { type: 'play', card: 1, target: 2, guess: 5 }).state
    expect(at(miss)[2]![5]).toBe(0)
    const beat = act(setup([[4, 1], [3, 6], [5]], { turn: 1 }), 1, { type: 'play', card: 3, target: 2 }).state
    expect(at(beat)[1]!.slice(1, 6)).toEqual([0, 0, 0, 0, 0])
    const countess = act(setup([[4], [7, 6], [2]], { turn: 1 }), 1, { type: 'play', card: 7 }).state
    expect(at(countess)[1]![5]! + at(countess)[1]![6]!).toBeGreaterThan(0.6)
    const prince = act(setup([[4], [5, 6], [2]], { turn: 1 }), 1, { type: 'play', card: 5, target: 2 }).state
    expect(at(prince)[1]![7]).toBe(0)
  })
  it('知道对方是什么时，普通与大师都会用卫兵、王子、男爵直接拿下', () => {
    for (const level of ['normal', 'hard'] as Difficulty[]) {
      const guard = setup([[1, 7], [6]], { known: [[null, 6], [null, null]] })
      expect(engine.ai(engine.view!(guard, 0), 0, level, rngFrom(1))).toEqual({ type: 'play', card: 1, target: 1, guess: 6 })
      const prince = setup([[5, 2], [8]], { known: [[null, 8], [null, null]] })
      expect(engine.ai(engine.view!(prince, 0), 0, level, rngFrom(1))).toEqual({ type: 'play', card: 5, target: 1 })
      const baron = setup([[3, 6], [4]], { known: [[null, 4], [null, null]] })
      expect(engine.ai(engine.view!(baron, 0), 0, level, rngFrom(1))).toEqual({ type: 'play', card: 3, target: 1 })
    }
  })
  it('大师单步很快', () => {
    let worst = 0
    for (let seed = 1; seed <= 12; seed++) {
      const { state: s } = start(engine, 4, {}, seed), t = performance.now()
      engine.ai(engine.view!(s, s.turn), s.turn, 'hard', rngFrom(seed))
      worst = Math.max(worst, performance.now() - t)
    }
    expect(worst).toBeLessThan(300)
  })
})

describe('自对弈', () => {
  const CHINESE = /[\u4e00-\u9fa5]/, BAD = /undefined|NaN|null|\[object/
  it.each([2, 3, 4])('%i 人三档难度都能打完，解说与得分构成正确', (n) => {
    for (const difficulty of ['easy', 'normal', 'hard'] as Difficulty[]) {
      let before: LoveState | null = null
      const finals = playToEnd(engine, n, {
        seeds: difficulty === 'hard' ? 2 : 6, seedFrom: n * 10, difficulty, options: { fast: difficulty !== 'easy' },
        check: (next, action) => {
          if (before) {
            // 完整状态、当事人视角、观战视角都要能解说
            const seat = action.type === 'play' ? before.turn : engine.active(before)[0]!
            for (const s of [before, engine.view!(before, seat), engine.view!(before, null)]) { const e = explain(s, seat, action); expect(e.text).toMatch(CHINESE); expect(`${e.text}${e.why ?? ''}${(e.targets ?? []).join()}`).not.toMatch(BAD) }
            for (const m of next.log) expect(outcome(m, (i) => `P${i}`)).not.toMatch(BAD)
          }
          before = next
        },
      })
      for (const s of finals) {
        const { winners, scores } = engine.result(s)!
        expect(winners).toEqual(scores!.flatMap((v, i) => (v >= s.goal ? [i] : [])))
        expect(winners.length).toBeGreaterThan(0)
        const rows = summarize(s).breakdown!.filter((r) => !r.plain)
        expect(scores!.map((_, i) => rows.reduce((sum, r) => sum + r.values[i]!, 0))).toEqual(scores)
        expect(engine.score!(s, winners[0]!)).toBe(`${s.goal}/${s.goal}`)
      }
      before = null
    }
  })
  /** 让 level 坐每个座位各打若干场，返回徽章占比 */
  function share(level: Difficulty, others: Difficulty, n: number, games: number) {
    let mine = 0, all = 0
    for (let g = 0; g < games; g++) {
      const me = g % n, rng = rngFrom(g * 7919 + 5)
      let s = engine.init(seats(n), 500 + g, { fast: true }, 0)
      for (let i = 0; !engine.result(s); i++) {
        const seat = engine.active(s)[0]!
        s = engine.reduce(s, seat, engine.ai(engine.view!(s, seat), seat, seat === me ? level : others, rng), { rand: Math.floor(rng() * 2 ** 32), now: i }).state
      }
      mine += s.badges[me]!
      all += s.badges.reduce((a, b) => a + b, 0)
    }
    return mine / all
  }
  it('大师强于普通，普通强于轻松', () => {
    expect(share('hard', 'easy', 2, 60)).toBeGreaterThan(0.6)
    expect(share('hard', 'normal', 2, 80)).toBeGreaterThan(0.53)
    expect(share('normal', 'easy', 2, 200)).toBeGreaterThan(0.57)
    // 四人局平均 0.25
    expect(share('hard', 'easy', 4, 60)).toBeGreaterThan(0.31)
  })
})

describe('模块', () => {
  it('规则、引导与 AI 节奏', () => {
    expect(game).toMatchObject({ hint: true, undo: true, secrets: true })
    expect(game.guide.tour).toHaveLength(3)
    expect(game.guide.flow).toHaveLength(3)
    const s = setup([[3, 6], [5], [2]])
    expect(game.aiDelay(s)).toBeGreaterThan(0)
    expect(game.aiDelay(act(s, 0, { type: 'play', card: 3, target: 1 }).state)).toBeGreaterThan(game.aiDelay(s))
  })
  it('不改入参：推演用的 play 只动自己复制的状态', () => {
    const s = setup([[1, 4], [5], [2]]), copy = JSON.stringify(s), view = engine.view!(s, 0)
    engine.ai(view, 0, 'hard', rngFrom(1))
    expect(JSON.stringify(s)).toBe(copy)
    const mine = structuredClone(s)
    play(mine, 0, { type: 'play', card: 4 }, 0, null)
    expect(mine.log).toHaveLength(1)
    expect(JSON.stringify(s)).toBe(copy)
  })
})

// ---------------- 界面：桌景和赢下那一刻 ----------------
/** 坐到 0 号，界面收到的和联机时一样；finish 走最后一步 */
/* eslint-disable @typescript-eslint/no-explicit-any */
async function sit(first: LoveState, over: { mode?: 'online' | 'replay'; mySeat?: number | null } = {}) {
  vi.useFakeTimers()
  Element.prototype.animate = (() => ({ finished: Promise.resolve() })) as never
  const seat = over.mySeat === undefined ? 0 : over.mySeat, listeners = new Set<any>()
  const session: any = shallowReactive({
    mode: over.mode ?? 'online', state: engine.view!(first, seat), mySeat: seat, result: null, busy: false, active: [], isMyTurn: false, dispatch() {}, onEvents(fn: any) { listeners.add(fn); return () => listeners.delete(fn) },
    players: first.players.map((_: unknown, i: number) => ({ seat: i, id: `p${i}`, name: `玩家${i}`, avatar: null, kind: 'human', difficulty: 'normal', connected: true, autopilot: false })),
  })
  const View = (await import('../../src/games/loveletter/View.vue')).default
  const app = createApp({ render: () => h(View as any, { session, conn: null }) })
  app.mount(document.body.appendChild(document.createElement('div')))
  await vi.advanceTimersByTimeAsync(20)
  onTestFinished(() => { app.unmount(); document.body.replaceChildren(); vi.useRealTimers(); localStorage.clear() })
  return {
    session,
    async finish(who: number, action: LoveAction, wait: number) {
      const { state, events } = engine.reduce(first, who, action, ctx), before = session.state
      session.result = engine.result(state)
      session.state = engine.view!(state, seat)
      listeners.forEach((fn: any) => fn(engine.viewEvents ? engine.viewEvents(events, seat, state) : events, session.state, before))
      await vi.advanceTimersByTimeAsync(wait)
      return state
    },
  }
}
describe('信飞出去', () => {
  /** 差一枚徽章就赢整场，who 用卫兵猜中对方 */
  const brink = (who: number) => { const s = setup(who ? [[5], [1, 4]] : [[1, 4], [5]], { turn: who }); return { ...s, badges: s.badges.map((_, i) => (i === who ? s.goal - 1 : 0)) } }
  const hit = (who: number): LoveAction => ({ type: 'play', card: 1, target: 1 - who, guess: 5 })
  it('赢下整场：最后一手演完信才出来，不抢在前面', async () => {
    const t = await sit(brink(0))
    expect(document.querySelector('.ll > .table-scene')).not.toBeNull()
    await t.finish(0, hit(0), 800)
    expect(document.querySelector('.ltr')).toBeNull()
    await vi.advanceTimersByTimeAsync(4000)
    expect(document.querySelector('.ltr')).not.toBeNull()
    t.session.result = null
    await vi.advanceTimersByTimeAsync(20)
    expect(document.querySelector('.ltr')).toBeNull()
  })
  it('只赢一小局不演', async () => {
    const t = await sit({ ...brink(0), badges: [0, 0] })
    await t.finish(0, hit(0), 5000)
    expect([t.session.result, document.querySelector('.ltr')]).toEqual([null, null])
  })
  it.each([['输了', 1, {}], ['复盘', 0, { mode: 'replay' as const }], ['观战', 0, { mySeat: null }]])('%s不演', async (_, who, over) => {
    const t = await sit(brink(who), over)
    await t.finish(who, hit(who), 5000)
    expect(t.session.result).not.toBeNull()
    expect(document.querySelector('.ltr')).toBeNull()
  })
})
