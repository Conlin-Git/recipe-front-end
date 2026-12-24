// @vitest-environment jsdom
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { createApp, h, shallowReactive } from 'vue'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, GameEvent } from '../../src/games/core/types'
import { CARDS, idsOf, INFO, type Kind, KINDS, kindOf } from '../../src/games/kittens/data'
import { engine } from '../../src/games/kittens/engine'
import { explain, record, summarize } from '../../src/games/kittens/explain'
import game from '../../src/games/kittens/index'
import { aliveSeats, bombOdds, bombsIn, GIVE_MS, moveOf, pileKinds, type KittensAction, type KittensState, LATE, SLACK, waiting, WINDOW } from '../../src/games/kittens/rules'
import { playToEnd, seats, start } from './helpers'

vi.hoisted(() => { Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), ResizeObserver: class { observe() {} unobserve() {} disconnect() {} } }) })
vi.mock('../../src/design-system/sound', () => ({ play: () => {}, vibrate: () => {} }))

const ctx = { rand: 7, now: 1000 }
const LEVELS: Difficulty[] = ['easy', 'normal', 'hard']
const viewers = (n: number) => [...Array.from({ length: n }, (_, i) => i), null]

/**
 * 摆一个局面：hands 与 deck 都写牌种，deck 从上往下写。没用到的牌放进移出区，保证总数仍是 56。
 */
function setup(hands: Kind[][], deck: Kind[], extra: Partial<KittensState> = {}): KittensState {
  const free = new Map(KINDS.map((k) => [k, idsOf(k)]))
  const take = (k: Kind) => { const id = free.get(k)!.shift(); if (id === undefined) throw new Error(`${k} 不够用`); return id }
  const h = hands.map((row) => row.map(take)), d = deck.map(take).reverse()
  const s = start(engine, hands.length, {}, 3).state
  return { ...s, hands: h, counts: h.map((x) => x.length), deck: d, left: d.length, pile: [], gone: [...free.values()].flat(), turn: 0, ...extra }
}
/** 把几张没用到的牌放进弃牌堆 */
function litter(s: KittensState, pile: Kind[]): KittensState {
  const gone = [...s.gone], ids = pile.map((k) => gone.splice(gone.findIndex((c) => kindOf(c) === k), 1)[0]!)
  return { ...s, gone, pile: ids }
}
const why = (s: KittensState, seat: number, action: unknown, c = ctx) => engine.validate(s, seat, action as KittensAction, c)
function act(s: KittensState, seat: number, action: KittensAction, c = ctx) {
  expect(why(s, seat, action, c)).toBeNull()
  return engine.reduce(s, seat, action, c)
}
const ids = (s: KittensState, seat: number, kind: Kind, n = 1) => s.hands[seat]!.filter((c) => kindOf(c) === kind).slice(0, n)
const playAs = (s: KittensState, seat: number, kind: Kind, more: { n?: number; target?: number; want?: Kind } = {}, c = ctx) => {
  const { n = 1, ...rest } = more
  return act(s, seat, { type: 'play', cards: ids(s, seat, kind, n), ...rest }, c)
}
const nope = (s: KittensState, seat: number, c = ctx) => act(s, seat, { type: 'nope', card: ids(s, seat, 'nope')[0]!, on: s.pending!.nopes.length }, c)
/** 所有人都不否决，返回结算那一步 */
function pass(s: KittensState, c = ctx) {
  let r = { state: s, events: [] as GameEvent[] }
  while (r.state.phase === 'nope') r = act(r.state, waiting(r.state)[0]!, { type: 'pass', on: r.state.pending!.nopes.length }, c)
  return r
}
/** 打出并让它顺利生效 */
const use = (s: KittensState, seat: number, kind: Kind, more: { n?: number; target?: number; want?: Kind } = {}) => pass(playAs(s, seat, kind, more).state)
const kinds = (list: number[]) => list.map(kindOf)
const everything = (s: KittensState) => [...s.hands.flat(), ...s.deck, ...s.pile, ...s.gone, ...(s.bomb === null ? [] : [s.bomb])].sort((a, b) => a - b)
const ALL = CARDS.map((_, id) => id)

describe('开局', () => {
  it('56 张，各种牌的张数正确', () => {
    expect(CARDS).toHaveLength(56)
    expect(Object.fromEntries(KINDS.map((k) => [k, idsOf(k).length]))).toEqual({ bomb: 4, defuse: 6, attack: 4, favor: 4, nope: 5, shuffle: 4, skip: 4, future: 5, 'cat-1': 4, 'cat-2': 4, 'cat-3': 4, 'cat-4': 4, 'cat-5': 4 })
    expect(new Set(KINDS.map((k) => INFO[k].name)).size).toBe(KINDS.length)
  })
  // 牌堆 = 46 张普通牌 − 7×人数 + 炸弹 + 放回的拆弹
  it.each([[2, 35, 1, 2, 5], [3, 30, 2, 3, 2], [4, 23, 3, 2, 1], [5, 16, 4, 1, 0]])('%i 人：牌堆 %i 张，炸弹 %i，拆弹 %i，移出 %i 张', (n, left, bombs, defuses, gone) => {
    const first = new Set<number>()
    for (let seed = 1; seed <= 40; seed++) {
      const { state: s } = start(engine, n, {}, seed)
      expect(everything(s)).toEqual(ALL)
      expect(s).toMatchObject({ left, turns: 1, attacked: false, phase: 'play' })
      expect(s.deck).toHaveLength(left)
      expect(kinds(s.deck).filter((k) => k === 'bomb')).toHaveLength(bombs)
      expect(kinds(s.deck).filter((k) => k === 'defuse')).toHaveLength(defuses)
      expect(s.gone).toHaveLength(gone)
      for (const h of s.hands) { expect(h).toHaveLength(8); expect(kinds(h).filter((k) => k === 'defuse')).toHaveLength(1); expect(kinds(h)).not.toContain('bomb') }
      expect(bombsIn(s)).toBe(bombs)
      first.add(s.turn)
    }
    expect(first.size).toBe(n)
  })
})

describe('攻击与跳过', () => {
  const deck: Kind[] = ['cat-1', 'cat-1', 'cat-2', 'cat-2', 'cat-3', 'cat-3', 'bomb', 'bomb']
  it('攻击不摸牌，下家连续 2 个回合；再攻击累加成 4，再加成 6', () => {
    const s = setup([['attack', 'defuse'], ['attack'], ['attack']], deck)
    const a = use(s, 0, 'attack')
    expect(a.state).toMatchObject({ turn: 1, turns: 2, attacked: true, left: 8 })
    expect(a.events).toContainEqual({ type: 'attack', seat: 0, target: 1, turns: 2 })
    const b = use(a.state, 1, 'attack').state
    expect(b).toMatchObject({ turn: 2, turns: 4, attacked: true })
    expect(use(b, 2, 'attack').state).toMatchObject({ turn: 0, turns: 6, attacked: true })
  })
  it('被攻击的人先摸掉一个回合再攻击：剩 1 加 2 等于 3', () => {
    let s = use(setup([['attack'], ['attack'], ['nope']], deck), 0, 'attack').state
    s = act(s, 1, { type: 'draw' }).state
    expect(s).toMatchObject({ turn: 1, turns: 1, attacked: true })
    expect(use(s, 1, 'attack').state).toMatchObject({ turn: 2, turns: 3 })
  })
  it('自己的普通回合不累加；2 个回合都走完后轮到下家，恢复 1 个回合', () => {
    let s = use(setup([['attack'], ['nope'], ['attack']], deck), 0, 'attack').state
    s = act(act(s, 1, { type: 'draw' }).state, 1, { type: 'draw' }).state
    expect(s).toMatchObject({ turn: 2, turns: 1, attacked: false })
    expect(use(s, 2, 'attack').state).toMatchObject({ turn: 0, turns: 2 })
  })
  it('跳过不摸牌，只抵一个回合', () => {
    const s = setup([['skip'], ['skip', 'skip'], ['nope']], deck)
    expect(use(s, 0, 'skip').state).toMatchObject({ turn: 1, turns: 1, left: 8 })
    const hit = { ...s, turn: 1, turns: 2, attacked: true }
    const once = use(hit, 1, 'skip').state
    expect(once).toMatchObject({ turn: 1, turns: 1, attacked: true, left: 8 })
    expect(use(once, 1, 'skip').state).toMatchObject({ turn: 2, turns: 1, attacked: false })
  })
  it('下家已经出局时顺延', () => {
    const s = setup([['attack'], [], ['nope']], deck, { alive: [true, false, true], outs: [1] })
    expect(use(s, 0, 'attack').state).toMatchObject({ turn: 2, turns: 2 })
  })
})

describe('否决', () => {
  const base = () => setup([['skip', 'nope', 'nope'], ['nope', 'nope'], ['cat-1']], ['cat-2', 'bomb', 'bomb'])
  it('一次失效、两次恢复、三次又失效；失效的牌也进弃牌堆，回合继续', () => {
    let s = playAs(base(), 0, 'skip').state
    expect(pass(s).state).toMatchObject({ turn: 1, phase: 'play' })
    s = nope(s, 1).state
    const one = pass(s)
    expect(one.state).toMatchObject({ turn: 0, turns: 1, phase: 'play' })
    expect(one.events[0]).toMatchObject({ type: 'settle', ok: false, nopes: 1 })
    expect(kinds(one.state.pile)).toEqual(['skip', 'nope'])
    s = nope(s, 0).state
    expect(pass(s).state).toMatchObject({ turn: 1, phase: 'play' })
    s = nope(s, 1).state
    const three = pass(s).state
    expect(three).toMatchObject({ turn: 0, phase: 'play', stats: { noped: [1, 2, 0] } })
    expect(everything(three)).toEqual(ALL)
    // 被否决后还是自己的回合，可以继续摸牌
    expect(act(three, 0, { type: 'draw' }).state).toMatchObject({ turn: 1, left: 2 })
  })
  it('窗口里除出牌者外的存活玩家都可行动，打出否决后换成其他人重新表态', () => {
    let s = playAs(base(), 0, 'skip').state
    expect(engine.active(s)).toEqual([1, 2])
    s = act(s, 2, { type: 'pass', on: 0 }).state
    expect(engine.active(s)).toEqual([1])
    s = nope(s, 1, { rand: 1, now: 2500 }).state
    expect(engine.active(s)).toEqual([0, 2])
    expect(s.pending!.until).toBe(2500 + WINDOW)
    expect(engine.active({ ...s, alive: [true, true, false] })).toEqual([0])
  })
  it('有人不表态时，到点由 deadline 自动结算，提前不行', () => {
    const s = act(playAs(base(), 0, 'skip').state, 1, { type: 'pass', on: 0 }).state
    const due = engine.deadline!(s)!
    expect(due).toEqual({ at: ctx.now + WINDOW, seat: 0, action: { type: 'settle' } })
    expect(why(s, due.seat, due.action, { rand: 1, now: due.at - SLACK - 1 })).toContain('还没到时间')
    const done = act(s, due.seat, due.action, { rand: 1, now: due.at }).state
    expect(done).toMatchObject({ turn: 1, phase: 'play', pending: null })
    expect(engine.deadline!(done)).toBeNull()
  })
  it('结算来得太晚（房主切后台、悔棋）会补一次完整窗口，只补一次', () => {
    const s = playAs(base(), 0, 'skip').state, late = s.pending!.until + LATE + 1
    const again = act(s, 0, { type: 'settle' }, { rand: 1, now: late }).state
    expect(again.pending).toMatchObject({ until: late + WINDOW, renewed: true })
    expect(act(again, 0, { type: 'settle' }, { rand: 1, now: late * 10 }).state).toMatchObject({ phase: 'play', turn: 1 })
  })
  it('两人同时按否决只算先到的一张，后到的牌还在手里，也只有本人知道', () => {
    const s = setup([['skip'], ['nope'], ['nope']], ['cat-2', 'bomb', 'bomb'])
    const first = nope(playAs(s, 0, 'skip').state, 1).state
    const late = act(first, 2, { type: 'nope', card: ids(first, 2, 'nope')[0]!, on: 0 })
    expect(late.state).toEqual(first)
    expect(late.events).toEqual([{ type: 'late', seat: 2 }])
    expect(viewers(3).map((v) => engine.viewEvents!(late.events, v, late.state).length)).toEqual([0, 0, 1, 0])
    // 看到否决之前按下的「不否决」也不算数
    expect(act(first, 2, { type: 'pass', on: 0 }).state).toEqual(first)
  })
  it('不能否决自己刚打出的牌；自己的行动被否决后可以反否决', () => {
    let s = playAs(base(), 0, 'skip').state
    expect(why(s, 0, { type: 'nope', card: ids(s, 0, 'nope')[0], on: 0 })).toContain('不能否决自己')
    expect(why(s, 0, { type: 'pass', on: 0 })).toContain('等其他人')
    s = nope(s, 1).state
    expect(why(s, 1, { type: 'nope', card: ids(s, 1, 'nope')[0], on: 1 })).toContain('不能否决自己')
    expect(nope(s, 0).state.pending!.nopes).toHaveLength(2)
  })
  it('炸弹猫和拆弹没有否决窗口', () => {
    const s = act(setup([['defuse'], ['nope']], ['bomb', 'cat-1']), 0, { type: 'draw' }).state
    expect(s.phase).toBe('bury')
    expect(why(s, 1, { type: 'nope', card: ids(s, 1, 'nope')[0], on: 0 })).toContain('没有可以否决')
  })
})

describe('索取与猫牌', () => {
  const deck: Kind[] = ['cat-5', 'cat-5', 'bomb', 'bomb']
  it('索取：由对方挑一张，之后仍是自己的回合', () => {
    const s = use(setup([['favor'], ['skip', 'cat-1'], ['cat-2']], deck), 0, 'favor', { target: 1 }).state
    expect(s).toMatchObject({ phase: 'give', ask: { seat: 0, target: 1 } })
    expect(engine.active(s)).toEqual([1])
    expect(why(s, 0, { type: 'draw' })).toContain('等对方挑牌')
    expect(why(s, 1, { type: 'give', card: s.hands[2]![0] })).toContain('自己手里')
    expect(why(s, 2, { type: 'give', card: s.hands[2]![0] })).toContain('不是你')
    const card = ids(s, 1, 'cat-1')[0]!
    const done = act(s, 1, { type: 'give', card })
    expect(done.state).toMatchObject({ phase: 'play', turn: 0, ask: null, counts: [1, 1, 1] })
    expect(done.state.hands[0]).toEqual([card])
    expect(viewers(3).map((v) => engine.viewEvents!(done.events, v, done.state)[0]!.card)).toEqual([card, card, null, null])
  })
  it('对方没手牌不能选，也不能选自己和出局的人', () => {
    const s = setup([['favor', 'cat-1', 'cat-1'], [], ['skip'], []], deck, { alive: [true, true, true, false], outs: [3] })
    const favor = (target: unknown) => why(s, 0, { type: 'play', cards: ids(s, 0, 'favor'), target })
    expect(favor(1)).toContain('没有牌')
    expect(favor(0)).toContain('不能选自己')
    expect(favor(3)).toContain('出局')
    expect(favor(9)).toBe('没有这名玩家')
    expect(favor(null)).toBe('选一名对手')
    expect(why(s, 0, { type: 'play', cards: ids(s, 0, 'cat-1', 2), target: 1 })).toContain('没有牌')
  })
  it('被索取的人用掉最后一张否决后手里没牌：索取落空', () => {
    let s = playAs(setup([['favor', 'nope'], ['nope'], ['cat-1']], deck), 0, 'favor', { target: 1 }).state
    s = nope(nope(s, 1).state, 0).state
    const done = pass(s)
    expect(done.state).toMatchObject({ phase: 'play', turn: 0, ask: null })
    expect(done.events).toContainEqual({ type: 'empty', seat: 0, target: 1 })
  })
  it('多位真人时挑牌有时限，到点随机交出；单机不限时', () => {
    const s = use(setup([['favor'], ['skip', 'cat-1'], ['cat-2']], deck), 0, 'favor', { target: 1 }).state
    const due = engine.deadline!(s)!
    expect(due).toEqual({ at: ctx.now + GIVE_MS, seat: 1, action: { type: 'settle' } })
    expect(why(s, due.seat, due.action)).toContain('还没到时间')
    expect(act(s, due.seat, due.action, { rand: 3, now: due.at }).state).toMatchObject({ phase: 'play', counts: [1, 1, 1] })
    const solo = use(setup([['favor'], ['skip'], ['cat-2']], deck, { humans: 1 }), 0, 'favor', { target: 1 }).state
    expect(engine.deadline!(solo)).toBeNull()
    expect(why(solo, 1, { type: 'settle' }, { rand: 1, now: 1e12 })).toContain('还没到时间')
  })
  it('两张相同的猫随机偷一张，只有当事两人知道', () => {
    const s = playAs(setup([['cat-1', 'cat-1'], ['skip', 'attack', 'future'], ['cat-2']], deck), 0, 'cat-1', { n: 2, target: 1 }).state
    const got = new Set<Kind>()
    for (let rand = 0; rand < 60; rand++) {
      const { state, events } = pass(s, { rand, now: 1000 }), card = state.hands[0]![0]!
      expect(state.counts).toEqual([1, 2, 1])
      expect(viewers(3).map((v) => engine.viewEvents!(events, v, state).find((e) => e.type === 'move')!.card)).toEqual([card, card, null, null])
      got.add(kindOf(card))
    }
    expect(got.size).toBe(3)
  })
  it('三张点名：有就必须给，没有就落空', () => {
    const s = setup([['cat-1', 'cat-1', 'cat-1'], ['defuse', 'skip'], ['cat-2']], deck)
    const hit = use(s, 0, 'cat-1', { n: 3, target: 1, want: 'defuse' })
    expect(kinds(hit.state.hands[0]!)).toEqual(['defuse'])
    expect(hit.state.counts).toEqual([1, 1, 1])
    const miss = use(s, 0, 'cat-1', { n: 3, target: 1, want: 'attack' })
    expect(miss.state).toMatchObject({ counts: [0, 2, 1], turn: 0, phase: 'play' })
    expect(miss.events).toContainEqual({ type: 'miss', seat: 0, target: 1, want: 'attack' })
    expect(miss.state.log.at(-1)).toMatchObject({ type: 'triple', ok: true, hit: false })
    expect(why(s, 0, { type: 'play', cards: ids(s, 0, 'cat-1', 3), target: 1 })).toContain('想要的牌')
    expect(why(s, 0, { type: 'play', cards: ids(s, 0, 'cat-1', 3), target: 1, want: 'bomb' })).toContain('想要的牌')
  })
  it('不能打出的组合都说明原因', () => {
    const s = setup([['cat-1', 'cat-1', 'cat-1', 'cat-1', 'cat-2', 'defuse', 'nope', 'skip', 'skip'], ['skip'], ['cat-3']], deck)
    const play = (cards: number[], more = {}) => why(s, 0, { type: 'play', cards, ...more })
    expect(play(ids(s, 0, 'cat-1'))).toContain('单张猫牌')
    expect(play([...ids(s, 0, 'cat-1'), ...ids(s, 0, 'cat-2')])).toContain('同名牌')
    expect(play([...ids(s, 0, 'skip', 2), ...ids(s, 0, 'nope')])).toContain('同名牌')
    expect(play(ids(s, 0, 'cat-1', 4))).toContain('四张凑不成')
    expect(play([...ids(s, 0, 'cat-1', 2), ...['cat-2', 'nope', 'skip'].flatMap((k) => ids(s, 0, k as Kind))])).toContain('不同名')
    expect(play(s.hands[0]!.slice(0, 6))).toContain('最多打五张')
    expect(play(ids(s, 0, 'defuse'))).toContain('自动用掉')
    expect(play(ids(s, 0, 'nope'))).toContain('有人出牌时')
    expect(play(ids(s, 0, 'skip'), { target: 1 })).toContain('不需要指定')
    expect(play(ids(s, 1, 'skip'))).toContain('不在你手里')
    expect(play([])).toContain('先选')
  })
})

describe('任意牌都能凑组合', () => {
  const deck: Kind[] = ['cat-5', 'cat-5', 'bomb', 'bomb']
  const FIVE: Kind[] = ['cat-1', 'cat-2', 'skip', 'nope', 'attack']
  const five = (s: KittensState, want?: unknown, more = {}) => ({ type: 'play', cards: FIVE.flatMap((k) => ids(s, 0, k)), want, ...more }) as KittensAction
  it('除炸弹猫外的任何牌，两张同名随机偷一张、三张同名点名要牌，都不执行牌面效果', () => {
    for (const kind of KINDS.filter((k) => k !== 'bomb')) {
      const other: Kind = kind === 'cat-3' ? 'cat-4' : 'cat-3', s = setup([[kind, kind, kind], [other], []], ['bomb', 'bomb'])
      const pair = use(s, 0, kind, { n: 2, target: 1 }).state
      expect(kinds(pair.hands[0]!), kind).toEqual([kind, other])
      const triple = use(s, 0, kind, { n: 3, target: 1, want: other }).state
      expect(kinds(triple.hands[0]!), kind).toEqual([other])
      for (const t of [pair, triple]) expect(t).toMatchObject({ phase: 'play', turn: 0, turns: 1, left: 2, known: [[], [], []] })
    }
  })
  it('组合可以被否决，否决后牌照样弃掉；两张攻击被否决不影响回合', () => {
    const s = setup([['attack', 'attack', 'nope'], ['nope', 'cat-1'], ['cat-2']], deck)
    const off = pass(nope(playAs(s, 0, 'attack', { n: 2, target: 1 }).state, 1).state)
    expect(off.state).toMatchObject({ turn: 0, turns: 1, phase: 'play', counts: [1, 1, 1] })
    expect(kinds(off.state.pile)).toEqual(['attack', 'attack', 'nope'])
    // 再否决一次又有效
    expect(pass(nope(nope(playAs(s, 0, 'attack', { n: 2, target: 1 }).state, 1).state, 0).state).state.counts).toEqual([1, 0, 1])
  })
  it('五张各不相同：从弃牌堆拿走选好的那张，所有人都看得到拿了什么', () => {
    const s = litter(setup([[...FIVE, 'cat-3'], ['nope'], ['cat-2']], deck), ['defuse', 'future', 'future'])
    expect(pileKinds(s)).toEqual(['defuse', 'future'])
    const played = act(s, 0, five(s, 'defuse'))
    expect(played.state).toMatchObject({ phase: 'nope', counts: [1, 1, 1], pending: { what: 'five', want: 'defuse', target: null } })
    expect(engine.active(played.state)).toEqual([1, 2])
    const { state, events } = pass(played.state)
    expect(kinds(state.hands[0]!)).toEqual(['cat-3', 'defuse'])
    expect(state).toMatchObject({ phase: 'play', turn: 0, turns: 1, left: 4, counts: [2, 1, 1] })
    expect(kinds(state.pile).sort()).toEqual(['future', 'future', ...FIVE].sort())
    expect(everything(state)).toEqual(ALL)
    expect(state.log.at(-1)).toMatchObject({ type: 'five', want: 'defuse', ok: true })
    for (const v of viewers(3)) {
      expect(engine.viewEvents!(events, v, state)).toContainEqual({ type: 'take', seat: 0, card: state.hands[0]![1] })
      // 弃牌堆本来就是公开的，手牌仍然只有自己看得到
      expect(engine.view!(state, v).pile).toEqual(state.pile)
      expect(engine.view!(state, v).hands[0]).toEqual(v === 0 ? state.hands[0] : [])
    }
  })
  it('五张组合被否决：牌白打，弃牌堆不动', () => {
    const s = litter(setup([FIVE, ['nope'], ['cat-2']], deck), ['defuse'])
    const { state, events } = pass(nope(act(s, 0, five(s, 'defuse')).state, 1).state)
    expect(state).toMatchObject({ phase: 'play', turn: 0, counts: [0, 0, 1] })
    expect(kinds(state.pile)).toEqual(['defuse', ...FIVE, 'nope'])
    expect(events.some((e) => e.type === 'take')).toBe(false)
  })
  it('五张组合只能拿弃牌堆里已有的牌，刚打出的不算，炸弹猫拿不到', () => {
    const s = litter(setup([FIVE, ['nope'], ['cat-2']], deck), ['defuse'])
    for (const want of [undefined, null, 'bomb', 'skip', 'future', 'x', 3, {}]) expect(why(s, 0, five(s, want)), String(want)).toContain('从弃牌堆里选')
    expect(why(s, 0, five(s, 'defuse', { target: 1 }))).toContain('不需要指定')
    expect(why({ ...s, pile: [] }, 0, five(s, 'defuse'))).toContain('空的')
    // 炸飞的人手牌进弃牌堆，那张炸弹猫不进
    const out = act(setup([['skip'], ['nope'], ['cat-2']], ['bomb', 'cat-5', 'bomb']), 0, { type: 'draw' }).state
    expect(pileKinds(out)).toEqual(['skip'])
  })
  it('解说和记录都说得清楚', () => {
    const s = litter(setup([[...FIVE, 'skip'], ['nope'], ['cat-2']], deck), ['defuse']), who = (seat: number) => `P${seat}`
    expect(explain(s, 0, five(s, 'defuse'))).toMatchObject({ text: '打出五张不同的牌，从弃牌堆拿拆弹' })
    expect(explain(s, 0, { type: 'play', cards: ids(s, 0, 'skip', 2), target: 1 }).text).toContain('打出两张跳过')
    const done = pass(act(s, 0, five(s, 'defuse')).state).state
    expect(record(done.log.at(-1)!, who)).toBe('用五张不同的牌，从弃牌堆拿拆弹')
  })
})

describe('摸牌、拆弹与出局', () => {
  it('有拆弹必须用掉，然后塞回顶部、中间、底部；只有自己记得位置', () => {
    const s = act(setup([['defuse', 'skip'], ['nope'], ['cat-1']], ['bomb', 'cat-2', 'cat-3', 'cat-4', 'bomb']), 0, { type: 'draw' })
    expect(s.events.map((e) => e.type)).toEqual(['bomb', 'defuse'])
    expect(s.state).toMatchObject({ phase: 'bury', turn: 0, left: 4, counts: [1, 1, 1] })
    expect(kinds(s.state.pile)).toEqual(['defuse'])
    expect(why(s.state, 0, { type: 'draw' })).toContain('先把炸弹猫塞回')
    for (const [at, order] of [[0, ['bomb', 'cat-2', 'cat-3', 'cat-4', 'bomb']], [2, ['cat-2', 'cat-3', 'bomb', 'cat-4', 'bomb']], [4, ['cat-2', 'cat-3', 'cat-4', 'bomb', 'bomb']]] as [number, Kind[]][]) {
      const { state, events } = act(s.state, 0, { type: 'bury', at })
      expect(kinds([...state.deck].reverse())).toEqual(order)
      expect(state).toMatchObject({ phase: 'play', turn: 1, turns: 1, left: 5, bomb: null })
      expect(everything(state)).toEqual(ALL)
      expect(state.known[0]).toEqual([...Array(at).fill(null), s.state.bomb])
      expect(bombOdds(state, 0, at)).toBe(1)
      for (const v of [1, 2, null]) {
        expect(engine.viewEvents!(events, v, state)).toEqual([{ type: 'bury', seat: 0, at: null }])
        expect(JSON.stringify(engine.view!(state, v))).toBe(JSON.stringify(engine.view!(act(s.state, 0, { type: 'bury', at: 1 }).state, v)))
      }
    }
    for (const at of [-1, 5, 1.5, null, '0']) expect(why(s.state, 0, { type: 'bury', at })).toContain('位置')
  })
  it('牌堆只剩炸弹猫时也能塞回去', () => {
    const s = act(setup([['defuse'], ['nope']], ['bomb']), 0, { type: 'draw' }).state
    expect(act(s, 0, { type: 'bury', at: 0 }).state).toMatchObject({ left: 1, turn: 1 })
  })
  it('被攻击时拆弹只算用掉一个回合', () => {
    const s = act(setup([['defuse'], ['nope']], ['bomb', 'cat-1', 'cat-2'], { turns: 2, attacked: true }), 0, { type: 'draw' }).state
    expect(act(s, 0, { type: 'bury', at: 2 }).state).toMatchObject({ turn: 0, turns: 1, attacked: true })
  })
  it('没有拆弹就出局：手牌全弃，炸弹移出游戏，剩余回合作废', () => {
    const s = setup([['skip', 'cat-1', 'nope'], ['cat-2'], ['cat-3']], ['bomb', 'cat-4', 'bomb'], { turns: 3, attacked: true, known: [[null, 46], [], []] })
    const { state, events } = act(s, 0, { type: 'draw' })
    expect(state).toMatchObject({ alive: [false, true, true], outs: [0], counts: [0, 1, 1], turn: 1, turns: 1, attacked: false, phase: 'play' })
    expect(kinds(state.pile)).toEqual(['skip', 'cat-1', 'nope'])
    expect(kinds(state.gone).filter((k) => k === 'bomb')).toHaveLength(3)
    expect(state.known[0]).toEqual([])
    expect(everything(state)).toEqual(ALL)
    expect(events.map((e) => e.type)).toEqual(['bomb', 'out'])
    expect(bombsIn(state)).toBe(1)
    expect(why(state, 0, { type: 'draw' })).toBe('你已经出局了')
    expect(engine.score!(state, 0)).toBe('出局')
  })
  it('只剩一人时获胜，按出局先后计分', () => {
    const s = setup([['cat-1'], ['cat-2'], []], ['bomb', 'cat-4'], { alive: [true, true, false], outs: [2], turn: 1 })
    const done = act(s, 1, { type: 'draw' }).state
    expect(engine.result(done)).toMatchObject({ winners: [0], scores: [2, 1, 0] })
    expect(engine.active(done)).toEqual([])
    expect(why(done, 0, { type: 'draw' })).toBe('对局已经结束')
  })
})

describe('透视与记忆', () => {
  const deck: Kind[] = ['cat-1', 'bomb', 'cat-2', 'cat-3', 'bomb']
  const looked = () => use(setup([['future', 'shuffle', 'defuse'], ['shuffle', 'defuse'], ['skip']], deck), 0, 'future')
  it('只有自己看到最上面 3 张', () => {
    const { state, events } = looked()
    expect(kinds(state.known[0]! as number[])).toEqual(['cat-1', 'bomb', 'cat-2'])
    expect(state.turn).toBe(0)
    for (const v of viewers(3)) {
      expect(engine.viewEvents!(events, v, state).find((e) => e.type === 'peek')!.cards).toEqual(v === 0 ? state.known[0] : null)
      expect(engine.view!(state, v).known[0]).toEqual(v === 0 ? state.known[0] : [])
    }
    expect([bombOdds(state, 0), bombOdds(state, 0, 1), bombOdds(state, 0, 3), bombOdds(state, null)]).toEqual([0, 1, 0.5, 0.4])
  })
  it('有人摸牌后往前移，洗牌后全部失效', () => {
    let s = act(looked().state, 0, { type: 'draw' }).state
    expect(kinds(s.known[0]! as number[])).toEqual(['bomb', 'cat-2'])
    expect(bombOdds(s, 0)).toBe(1)
    s = use(s, 1, 'shuffle').state
    expect(s.known).toEqual([[], [], []])
    expect(bombOdds(s, 0)).toBe(0.5)
    expect([...s.deck].sort()).toEqual([...looked().state.deck.slice(0, 4)].sort())
  })
  it('被否决的洗牌不影响记忆；别人塞回炸弹后失效', () => {
    let s = act(looked().state, 0, { type: 'draw' }).state
    s = act(s, 1, { type: 'draw' }).state
    expect(kinds(s.known[0]! as number[])).toEqual(['cat-2'])
    expect(act(s, 1, { type: 'bury', at: 3 }).state.known[0]).toEqual([])
    const t = setup([['nope'], ['shuffle'], []], deck, { turn: 1, known: [[36], [], []] })
    expect(pass(nope(playAs(t, 1, 'shuffle').state, 0).state).state.known[0]).toEqual([36])
  })
  it('自己塞回的位置随摸牌前移，之后再透视也不丢', () => {
    let s = act(setup([['defuse'], ['cat-5'], ['cat-5']], ['bomb', 'cat-1', 'cat-2', 'cat-3', 'cat-4', 'bomb']), 0, { type: 'draw' }).state
    s = act(s, 0, { type: 'bury', at: 4 }).state
    s = act(s, 1, { type: 'draw' }).state
    expect(s.known[0]).toEqual([null, null, null, 0])
    const again = use({ ...s, turn: 0, hands: [idsOf('future').slice(0, 1), ...s.hands.slice(1)] }, 0, 'future').state
    expect(kinds(again.known[0]! as number[])).toEqual(['cat-2', 'cat-3', 'cat-4', 'bomb'])
  })
  it('牌堆不足 3 张时有几张看几张', () => {
    const s = use(setup([['future'], ['skip']], ['cat-1', 'bomb']), 0, 'future').state
    expect(kinds(s.known[0]! as number[])).toEqual(['cat-1', 'bomb'])
  })
})

describe('隐藏信息', () => {
  it('整局里每个座位与观战者都看不到别人的手牌、牌堆和记忆', () => {
    for (const n of [2, 5]) for (let seed = 1; seed <= 3; seed++) {
      const rng = rngFrom(seed)
      let s = engine.init(seats(n), seed, {}, 0)
      for (let step = 1; !engine.result(s); step++) {
        const seat = engine.active(s)[0]!
        const action = engine.ai(engine.view!(s, seat), seat, 'normal', rng)
        const { state, events } = engine.reduce(s, seat, action, { rand: step, now: step * 100 })
        for (const v of viewers(n)) {
          const view = engine.view!(state, v)
          expect(view.deck).toEqual([])
          view.hands.forEach((h, i) => expect(h).toEqual(i === v ? state.hands[i] : []))
          view.known.forEach((k, i) => expect(k).toEqual(i === v ? state.known[i] : []))
          view.pending?.passed.forEach((p, i) => { if (i !== v) expect(p).toBe(false) })
          for (const e of engine.viewEvents!(events, v, state)) {
            if (e.type === 'draw' && e.seat !== v) expect(e.card).toBeNull()
            if (e.type === 'peek' && e.seat !== v) expect(e.cards).toBeNull()
            if (e.type === 'bury' && e.seat !== v) expect(e.at).toBeNull()
            if (e.type === 'move' && e.how !== 'name' && e.from !== v && e.to !== v) expect(e.card).toBeNull()
          }
        }
        s = state
      }
    }
  })
  it('否决窗口期间，谁手里有否决不影响任何人看到的内容、可行动座位和时限', () => {
    const build = (a: Kind, b: Kind) => playAs(setup([['skip', 'cat-1'], [a, 'cat-2'], [b, 'cat-3']], ['cat-4', 'bomb', 'bomb'], { gone: [] }), 0, 'skip').state
    const x = build('nope', 'future'), y = build('future', 'nope')
    for (const v of [0, null]) expect(engine.view!(x, v)).toEqual(engine.view!(y, v))
    expect(engine.active(x)).toEqual(engine.active(y))
    expect(engine.deadline!(x)).toEqual(engine.deadline!(y))
    expect(game.aiDelay(x)).toBe(game.aiDelay(y))
    // 有人表态之后，别人看到的可行动座位不变
    const passed = act(x, 1, { type: 'pass', on: 0 })
    expect(passed.events).toEqual([])
    for (const v of [0, 2, null]) expect(engine.active(engine.view!(passed.state, v))).toEqual([1, 2])
    expect(engine.active(engine.view!(passed.state, 1))).toEqual([2])
  })
})

describe('健壮性', () => {
  it('畸形动作都返回中文原因，不抛错', () => {
    const s = start(engine, 3, {}, 5).state, seat = s.turn
    const bad: unknown[] = [null, undefined, 0, 'draw', [], {}, { type: 'x' }, { type: 'play' }, { type: 'play', cards: null }, { type: 'play', cards: 'ab' }, { type: 'play', cards: [1.5] }, { type: 'play', cards: [-1] }, { type: 'play', cards: [99] }, { type: 'play', cards: [null] },
      { type: 'play', cards: [s.hands[seat]![0], s.hands[seat]![0]] }, { type: 'nope' }, { type: 'pass' }, { type: 'give' }, { type: 'bury' }, { type: 'settle' }]
    const pending = playAs(setup([['skip'], ['nope'], ['cat-1']], ['cat-2', 'bomb', 'bomb']), 0, 'skip').state
    const giving = use(setup([['favor'], ['nope'], ['cat-1']], ['cat-2', 'bomb', 'bomb']), 0, 'favor', { target: 1 }).state
    const more = [{ type: 'nope', card: null, on: 0 }, { type: 'nope', card: 18, on: 5 }, { type: 'nope', card: 18, on: -1 }, { type: 'nope', card: '18', on: 0 }, { type: 'pass', on: 0.5 }, { type: 'pass', on: null }, { type: 'give', card: '1' }, { type: 'give', card: {} }]
    for (const [state, who] of [[s, seat], [pending, 1], [giving, 1]] as const) for (const a of [...bad, ...more]) {
      const reason = why(state, who, a)
      expect(typeof reason, JSON.stringify(a)).toBe('string')
      expect(reason).toMatch(/[一-龥]/)
    }
    for (const who of [-1, 3, 1.5, null]) expect(why(s, who as number, { type: 'draw' })).toBe('座位不对')
    const favor = setup([['favor'], ['skip'], ['cat-1']], ['cat-2', 'bomb', 'bomb'])
    for (const target of [1.5, '1', {}, -1]) expect(why(favor, 0, { type: 'play', cards: ids(favor, 0, 'favor'), target })).toBe('没有这名玩家')
  })
  it.each([2, 3, 4, 5])('%i 人自对弈：三档难度都能打完，56 张始终守恒，解说完整', (n) => {
    for (const difficulty of LEVELS) {
      const who = (seat: number) => `P${seat}`
      let before: KittensState | null = null
      const finals = playToEnd(engine, n, {
        seeds: 8, difficulty,
        check: (s, action) => {
          expect(everything(s)).toEqual(ALL)
          expect(s.counts).toEqual(s.hands.map((h) => h.length))
          expect(s.left).toBe(s.deck.length)
          if (s.phase !== 'over') expect(kinds(s.deck).filter((k) => k === 'bomb')).toHaveLength(bombsIn(s))
          s.known.forEach((row) => row.forEach((c, i) => { if (c !== null) expect(c).toBe(s.deck[s.deck.length - 1 - i]) }))
          if (before && before.phase !== 'over') for (const state of [before, engine.view!(before, null)]) for (let seat = 0; seat < n; seat++) {
            const e = explain(state, seat, action)
            expect(`${e.text}${e.why ?? ''}`).not.toMatch(/undefined|NaN|null/)
            expect(e.text.length).toBeGreaterThan(1)
          }
          for (const entry of s.log) expect(record(entry, who)).not.toMatch(/undefined|NaN|null/)
          before = s.phase === 'over' ? null : s
        },
      })
      for (const s of finals) {
        const { scores, winners, reason } = engine.result(s)!
        expect(winners).toEqual(aliveSeats(s))
        expect([...scores!].sort()).toEqual(Array.from({ length: n }, (_, i) => i))
        expect(reason).not.toMatch(/undefined|NaN/)
        const rows = summarize(s).breakdown!.filter((r) => !r.plain)
        expect(scores!.map((_, i) => rows.reduce((sum, r) => sum + r.values[i]!, 0))).toEqual(scores)
      }
    }
  })
  it('模块定义完整', () => {
    expect(game).toMatchObject({ hint: true, undo: true, secrets: true, soloSeats: [2, 3, 4, 5] })
    expect(game.guide.tour).toHaveLength(3)
    expect(JSON.stringify(game.rules)).not.toMatch(/undefined/)
  })
})

describe('AI', () => {
  const duel = (levels: Difficulty[], seed: number) => {
    const rng = rngFrom(seed * 7919 + 13)
    let s = engine.init(seats(levels.length), seed, {}, 0)
    for (let n = 1; !engine.result(s); n++) {
      const list = engine.active(s), seat = list[Math.floor(rng() * list.length)]!
      s = engine.reduce(s, seat, engine.ai(engine.view!(s, seat), seat, levels[seat]!, rng), { rand: Math.floor(rng() * 2 ** 32), now: n * 1000 }).state
    }
    return engine.result(s)!.winners[0]!
  }
  const rate = (a: Difficulty, b: Difficulty, players: number, games: number) => {
    let wins = 0
    for (let g = 0; g < games; g++) { const at = g % players; if (duel(Array.from({ length: players }, (_, i) => (i === at ? a : b)), g + 1) === at) wins++ }
    return wins / games
  }
  it('大师明显强于普通和轻松，普通强于轻松', () => {
    expect(rate('hard', 'easy', 2, 300)).toBeGreaterThan(0.85)
    expect(rate('hard', 'normal', 2, 400)).toBeGreaterThan(0.65)
    expect(rate('normal', 'easy', 2, 300)).toBeGreaterThan(0.75)
    expect(rate('hard', 'easy', 4, 400)).toBeGreaterThan(0.42)
  })
  it('普通和大师：没有拆弹、弃牌堆里有，就用五张换回来，不拿拆弹去凑', () => {
    const hand: Kind[] = ['cat-1', 'cat-2', 'favor', 'shuffle', 'future', 'skip'], s = litter(setup([hand, ['cat-3'], ['cat-4']], ['cat-5', 'cat-5', 'bomb', 'bomb']), ['cat-1', 'defuse'])
    for (const level of ['normal', 'hard'] as Difficulty[]) {
      expect(engine.ai(engine.view!(s, 0), 0, level, rngFrom(1))).toEqual({ type: 'play', cards: hand.slice(0, 5).flatMap((k) => ids(s, 0, k)), want: 'defuse' })
      // 只有算上拆弹才够五种：不换
      const poor = litter(setup([['cat-1', 'cat-2', 'favor', 'shuffle', 'defuse'], ['cat-3'], ['cat-4']], ['cat-5', 'cat-5', 'bomb', 'bomb']), ['defuse'])
      for (let i = 0; i < 20; i++) { const a = engine.ai(engine.view!(poor, 0), 0, level, rngFrom(i)); if (a.type === 'play') expect(a.cards.length).toBeLessThan(4) }
    }
  })
  it('自对弈里真的会用到新组合', () => {
    const used = new Set<string>()
    for (const difficulty of LEVELS) for (const n of [3, 5]) playToEnd(engine, n, { seeds: 30, seedFrom: 100, difficulty, check: (_, a) => {
      if (a.type !== 'play' || a.cards.length < 2) return
      const move = moveOf(a.cards)
      if ('what' in move) used.add(`${difficulty} ${move.what}${kindOf(a.cards[0]!).startsWith('cat-') ? '' : ' 行动牌'}`)
    } })
    for (const difficulty of LEVELS) expect([...used].some((x) => x.startsWith(`${difficulty} five`)), difficulty).toBe(true)
    expect([...used].some((x) => /(pair|triple) 行动牌/.test(x))).toBe(true)
  })
  it('大师：知道最上面是炸弹就用攻击送给下家，没有攻击就跳过', () => {
    const rng = rngFrom(1)
    const s = setup([['attack', 'skip', 'defuse'], ['nope'], ['cat-1']], ['bomb', 'cat-2', 'bomb'], { known: [[0], [], []] })
    expect(engine.ai(engine.view!(s, 0), 0, 'hard', rng)).toEqual({ type: 'play', cards: ids(s, 0, 'attack') })
    const t = setup([['skip', 'defuse'], ['nope'], ['cat-1']], ['bomb', 'cat-2', 'bomb'], { known: [[0], [], []] })
    expect(engine.ai(engine.view!(t, 0), 0, 'hard', rng)).toEqual({ type: 'play', cards: ids(t, 0, 'skip') })
  })
  it('大师：塞回炸弹时多数情况让下家正好摸到，被攻击时算上自己还要摸的张数', () => {
    const base = act(setup([['defuse'], ['nope']], ['bomb', 'cat-1', 'cat-2', 'cat-3', 'cat-4']), 0, { type: 'draw' }).state
    for (const [turns, at] of [[1, 0], [2, 1], [3, 2]] as const) {
      const picks = Array.from({ length: 50 }, (_, i) => engine.ai(engine.view!({ ...base, turns }, 0), 0, 'hard', rngFrom(i)) as { at: number })
      expect(picks.filter((p) => p.at === at).length).toBeGreaterThan(35)
      expect(picks.every((p) => p.at >= at)).toBe(true)
    }
  })
  it('大师：点名要自己仅有的拆弹时否决，无关的牌不浪费否决；被索取时留住拆弹', () => {
    const s = setup([['cat-1', 'cat-1', 'cat-1', 'shuffle'], ['nope', 'defuse', 'cat-2'], ['cat-3']], ['cat-4', 'bomb', 'cat-5', 'bomb'])
    const ask = playAs(s, 0, 'cat-1', { n: 3, target: 1, want: 'defuse' }).state
    expect(engine.ai(engine.view!(ask, 1), 1, 'hard', rngFrom(1))).toMatchObject({ type: 'nope' })
    const calm = playAs(s, 0, 'shuffle').state
    expect(engine.ai(engine.view!(calm, 1), 1, 'hard', rngFrom(1))).toMatchObject({ type: 'pass' })
    const give = { ...s, phase: 'give' as const, ask: { seat: 0, target: 1, until: null } }
    expect(kindOf((engine.ai(engine.view!(give, 1), 1, 'hard', rngFrom(1)) as { card: number }).card)).toBe('cat-2')
  })
})

// ---------------- 界面：桌景和赢下那一刻 ----------------
/** 坐到 0 号，界面收到的和联机时一样；finish 走最后一步 */
/* eslint-disable @typescript-eslint/no-explicit-any */
async function sit(first: KittensState, over: { mode?: 'online' | 'replay'; mySeat?: number | null } = {}) {
  vi.useFakeTimers()
  Element.prototype.animate = (() => ({ finished: Promise.resolve() })) as never
  const seat = over.mySeat === undefined ? 0 : over.mySeat, listeners = new Set<any>()
  const session: any = shallowReactive({
    mode: over.mode ?? 'online', state: engine.view!(first, seat), mySeat: seat, result: null, busy: false, active: [], isMyTurn: false, dispatch() {}, onEvents(fn: any) { listeners.add(fn); return () => listeners.delete(fn) },
    players: first.hands.map((_: unknown, i: number) => ({ seat: i, id: `p${i}`, name: `玩家${i}`, avatar: null, kind: 'human', difficulty: 'normal', connected: true, autopilot: false })),
  })
  const View = (await import('../../src/games/kittens/View.vue')).default
  const app = createApp({ render: () => h(View as any, { session, conn: null }) })
  app.mount(document.body.appendChild(document.createElement('div')))
  await vi.advanceTimersByTimeAsync(20)
  onTestFinished(() => { app.unmount(); document.body.replaceChildren(); vi.useRealTimers(); localStorage.clear() })
  return {
    session,
    async finish(who: number, action: KittensAction, wait: number) {
      const { state, events } = engine.reduce(first, who, action, ctx), before = session.state
      session.result = engine.result(state)
      session.state = engine.view!(state, seat)
      listeners.forEach((fn: any) => fn(engine.viewEvents ? engine.viewEvents(events, seat, state) : events, session.state, before))
      await vi.advanceTimersByTimeAsync(wait)
      return state
    },
  }
}
describe('猫伸懒腰', () => {
  /** 轮到 who 摸牌，最上面就是炸弹，他没有拆弹 */
  const doom = (who: number) => setup([['cat-1', 'cat-2'], ['cat-3']], ['bomb', 'cat-4'], { turn: who })
  it('对手炸飞、只剩我：猫出来；换下一局收掉', async () => {
    const t = await sit(doom(1))
    expect(document.querySelector('.kit > .table-scene')).not.toBeNull()
    await t.finish(1, { type: 'draw' }, 30)
    expect(document.querySelector('.yawn')).not.toBeNull()
    t.session.result = null
    await vi.advanceTimersByTimeAsync(20)
    expect(document.querySelector('.yawn')).toBeNull()
  })
  it.each([['我炸了', 0, {}], ['复盘', 1, { mode: 'replay' as const }], ['观战', 1, { mySeat: null }]])('%s不演', async (_, who, over) => {
    const t = await sit(doom(who), over)
    await t.finish(who, { type: 'draw' }, 30)
    expect(t.session.result).not.toBeNull()
    expect(document.querySelector('.yawn')).toBeNull()
  })
})
