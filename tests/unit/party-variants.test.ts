/** 聚会与棋类的房规：白板猜词、坚持到底、湖中仙女、让子、限时。默认都关着，关着时和原来一样。 */
import { describe, expect, it } from 'vitest'
import { evilOf, type Role } from '../../src/games/avalon/data'
import { engine as avalon } from '../../src/games/avalon/engine'
import { explain as avalonExplain, summarize as avalonSummary } from '../../src/games/avalon/explain'
import avalonGame from '../../src/games/avalon/index'
import { type AvalonAction, type AvalonOptions, type AvalonState, checkedBy, isEvil, ladyOf, lookable } from '../../src/games/avalon/rules'
import { clueGiver, engine as codenames, type CodenamesAction, type CodenamesState } from '../../src/games/codenames/engine'
import { explain as codenamesExplain } from '../../src/games/codenames/explain'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, Seat } from '../../src/games/core/types'
import { engine as undercover, speaker, type UndercoverAction, type UndercoverOptions, type UndercoverState } from '../../src/games/undercover/engine'
import undercoverGame from '../../src/games/undercover/index'
import { think } from '../../src/games/xiangqi/ai'
import { engine as xiangqi, repetition, type XiangqiOptions, type XiangqiState } from '../../src/games/xiangqi/engine'
import { explain as xiangqiExplain } from '../../src/games/xiangqi/explain'
import { legalMoves, fromOf, moved, opening, toOf, type Odds } from '../../src/games/xiangqi/rules'
import { playToEnd, seats, start } from './helpers'

/* eslint-disable @typescript-eslint/no-explicit-any */
const LEVELS: Difficulty[] = ['easy', 'normal', 'hard']
const json = (x: unknown) => JSON.stringify(x)

// ==================== 谁是卧底 ====================

const T0 = 1_700_000_000_000
it('谁是卧底：主题填成 constructor 之类照样发得出词；两边只差空格的不算两个词', () => {
  for (const theme of ['constructor', 'toString', '__proto__']) {
    const s = undercover.init(seats(4), 3, { ...undercover.defaultOptions, theme }, T0)
    expect(undercover.reduce(s, 0, { type: 'time' }, { rand: 5, now: T0 + 60_000 }).state.words!.civilian).toMatch(/[一-龥]/)
  }
  const s = undercover.init(seats(4), 3, undercover.defaultOptions, T0)
  expect(undercover.validate(s, 0, { type: 'words', civilian: '苹果', undercover: '苹果 ' }, { rand: 1, now: T0 })).toBe('词语不合适')
})
const uc = (s: UndercoverState, seat: Seat, action: UndercoverAction, now = T0 + 1000) => {
  expect(undercover.validate(s, seat, action, { rand: 7, now }), json(action)).toBeNull()
  const before = json(s), { state, events } = undercover.reduce(s, seat, action, { rand: 7, now })
  expect(json(s)).toBe(before)
  expect(JSON.parse(json(state))).toEqual(state)
  return { state, events }
}
const deal = (roles: Array<'c' | 'u' | 'b'>, options: Partial<UndercoverOptions> = {}) => {
  const s = undercover.init(seats(roles.length), 5, { ...undercover.defaultOptions, blank: true, ...options }, T0)
  const cast = roles.map((r) => (r === 'c' ? 'civilian' : r === 'u' ? 'undercover' : 'blank') as const)
  return uc({ ...s, roles: cast }, 0, { type: 'words', civilian: '饺子', undercover: '包子' }).state
}
/** 说一轮，再把 target 投出去 */
function expel(s: UndercoverState, target: Seat) {
  while (s.phase === 'describe') s = uc(s, speaker(s)!, { type: 'say', text: '好吃' }).state
  let last = { state: s, events: [] as any[] }
  for (const i of undercover.active(s)) last = uc(last.state, i, { type: 'vote', target: i === target ? -1 : target })
  return last
}
const pass = (s: UndercoverState) => uc(s, 0, { type: 'time' }, s.endsAt).state

describe('谁是卧底：白板猜词', () => {
  const caught = (roles: Array<'c' | 'u' | 'b'> = ['c', 'c', 'c', 'c', 'u', 'b'], options: Partial<UndercoverOptions> = {}) => expel(deal(roles, { blankGuess: true, ...options }), roles.indexOf('b'))

  it('白板被投出：先让他猜，只有他能猜，限 25 秒', () => {
    const { state: s, events } = caught()
    expect(events).toEqual([{ type: 'out', seat: 5 }])
    expect(s).toMatchObject({ phase: 'guess', out: { seat: 5, role: 'blank' }, winner: null, guess: null, endsAt: T0 + 1000 + 25_000 })
    expect(undercover.active(s)).toEqual([5])
    expect(undercover.deadline!(s)).toEqual({ at: s.endsAt, seat: 0, action: { type: 'time' } })
    expect(undercover.result(s)).toBeNull()
    for (const seat of [0, 4]) for (const a of [{ type: 'guess', text: '饺子' }, { type: 'pass' }] as UndercoverAction[]) expect(undercover.validate(s, seat, a, { rand: 1, now: T0 })).toMatch(/白板/)
    expect(undercover.validate(s, 0, { type: 'time' }, { rand: 1, now: s.endsAt - 1000 })).toBe('时间还没到')
  })
  it('猜中：当场独赢，卧底不跟着赢；空格和标点不影响', () => {
    for (const text of ['饺子', ' 饺子 ', '饺子！']) {
      const { state, events } = uc(caught().state, 5, { type: 'guess', text })
      expect(events).toEqual([{ type: 'guess', seat: 5, hit: true }])
      expect(state).toMatchObject({ phase: 'reveal', winner: 'blank', guess: { seat: 5, hit: true } })
      const end = pass(state)
      expect(undercover.result(end)).toEqual({ winners: [5], reason: '白板猜中了平民词，独自获胜。平民词「饺子」，卧底词「包子」' })
      expect(undercover.active(end)).toEqual([])
    }
  })
  it('猜错、不猜、超时：照原来的规则算胜负', () => {
    const ways: Array<(s: UndercoverState) => UndercoverState> = [(s) => uc(s, 5, { type: 'guess', text: '包子' }).state, (s) => uc(s, 5, { type: 'pass' }).state, pass]
    for (const go of ways) {
      const on = go(caught().state)
      expect(on).toMatchObject({ phase: 'reveal', winner: null, guess: { seat: 5, hit: false } })
      expect(pass(on)).toMatchObject({ phase: 'describe', round: 2, out: null, guess: null })
      // 卧底先出局、白板最后一个出局：没猜中，平民赢
      let s = expel(deal(['c', 'c', 'c', 'c', 'u', 'b'], { blankGuess: true }), 4).state
      s = expel(pass(s), 5).state
      expect(s.phase).toBe('guess')
      expect(undercover.result(pass(go(s)))!.winners).toEqual([0, 1, 2, 3])
      expect(undercover.result(pass(uc(s, 5, { type: 'guess', text: '饺子' }).state))!.winners).toEqual([5])
    }
  })
  it('猜之前谁也看不到两个词，也看不到还没出局的人是什么身份', () => {
    const { state: s, events } = caught()
    for (const seat of [0, 1, 4, 5, null]) {
      const v = undercover.view!(s, seat), text = json([v, undercover.viewEvents?.(events, seat, s) ?? events])
      expect(v.words).toBeNull()
      expect(v.roles).toEqual([null, null, null, null, null, 'blank'])
      expect(text.includes('饺子')).toBe(seat === 0 || seat === 1)
      expect(text.includes('包子')).toBe(seat === 4)
    }
    expect(undercover.view!(s, 5).mine).toBe('')
    // 没猜中、还要接着打：猜的词大家看得到，真正的词和别人的身份仍然不公开
    const miss = uc(s, 5, { type: 'guess', text: '馒头' }).state
    for (const seat of [5, null]) { const v = undercover.view!(miss, seat); expect([v.words, v.guess!.text, json(v).includes('饺子')]).toEqual([null, '馒头', false]) }
    // 猜中以后才全部公开
    expect(undercover.view!(uc(s, 5, { type: 'guess', text: '饺子' }).state, null)).toMatchObject({ words: { civilian: '饺子' }, roles: s.roles })
  })
  it('残缺的猜测都挡住；托管直接放弃', () => {
    const { state: s } = caught()
    for (const text of [undefined, null, 5, '', '   ', '！！', '一二三四五六七八九', {}, ['饺子'], 'a'.repeat(5000)]) expect(undercover.validate(s, 5, { type: 'guess', text } as never, { rand: 1, now: T0 }), json(text)?.slice(0, 20)).toMatch(/[一-龥]/)
    expect(undercover.validate(s, 5, { type: 'guess', text: '一二三四五六七八' }, { rand: 1, now: T0 })).toBeNull()
    for (const level of LEVELS) expect(undercover.ai(undercover.view!(s, 5), 5, level, Math.random)).toEqual({ type: 'pass' })
    for (const phase of [deal(['c', 'c', 'c', 'u', 'b']), expel(deal(['c', 'c', 'c', 'u', 'b']), 0).state]) expect(undercover.validate(phase, 4, { type: 'guess', text: '饺子' }, { rand: 1, now: T0 })).toMatch(/白板/)
  })
  it('没开这条房规、投出的不是白板、旧房间：都不停下来猜', () => {
    expect(expel(deal(['c', 'c', 'c', 'c', 'u', 'b']), 5).state.phase).toBe('reveal')
    expect(expel(deal(['c', 'c', 'c', 'c', 'u', 'b'], { blankGuess: true }), 0).state.phase).toBe('reveal')
    const { guess: _guess, options, ...old } = deal(['c', 'c', 'c', 'c', 'u', 'b'])
    const { blankGuess: _a, holdout: _b, ...rules } = options
    expect(expel({ ...old, options: rules } as UndercoverState, 5).state).toMatchObject({ phase: 'reveal', winner: null })
    expect([deal(['c', 'c', 'u'], { blankGuess: 'x' as never }).options.blankGuess, undercover.init(seats(5), 1, {} as never, 0).options]).toEqual([true, { blank: false, seconds: 60, theme: '', blankGuess: false, holdout: false, llm: false }])
  })
  it('解说说得清楚', () => {
    const s = caught().state, say = (a: UndercoverAction) => undercoverGame.explain(s, 5, a).text
    expect([say({ type: 'guess', text: '馒头' }), say({ type: 'pass' }), say({ type: 'time' })]).toEqual(['猜平民词是「馒头」', '不猜平民词了', '时间到，进入下一步'])
  })
})

describe('谁是卧底：坚持到底', () => {
  /** 一直投平民，几轮后结束 */
  const fall = (roles: Array<'c' | 'u' | 'b'>, holdout: boolean) => {
    let s = deal(roles, { holdout }), rounds = 0
    while (!undercover.result(s)) { s = pass(expel(s, s.roles.findIndex((r, i) => r === 'civilian' && s.alive[i])).state); if (++rounds > 9) throw new Error('没有结束') }
    return { rounds, left: s.roles.filter((r, i) => r === 'civilian' && s.alive[i]).length, winners: undercover.result(s)!.winners }
  }
  it.each([
    [['c', 'c', 'c', 'u', 'b'], 1, 2],
    [['c', 'c', 'c', 'c', 'u', 'u', 'b'], 1, 3],
    [['c', 'c', 'c', 'c', 'u', 'b'], 2, 3],
    [['c', 'c', 'u'], 1, 1],
    [['c', 'c', 'c', 'u'], 2, 2],
  ] as Array<[Array<'c' | 'u' | 'b'>, number, number]>)('%j：原来 %i 轮，开了以后 %i 轮', (roles, before, after) => {
    expect(fall(roles, false).rounds).toBe(before)
    const long = fall(roles, true)
    expect([long.rounds, long.left]).toEqual([after, 1])
    expect(long.winners).toEqual(roles.flatMap((r, i) => (r === 'c' ? [] : [i])))
  })
  it('卧底和白板全部出局，照样是平民赢', () => {
    const s = pass(expel(pass(expel(deal(['c', 'c', 'c', 'u', 'b'], { holdout: true }), 3).state), 4).state)
    expect(undercover.result(s)!.winners).toEqual([0, 1, 2])
  })
  it('各种人数、两条房规一起开，全靠托管和超时也能结束或一直往下走', () => {
    for (let n = 3; n <= 8; n++) for (let seed = 1; seed <= 6; seed++) {
      const rng = rngFrom(seed * 97 + n)
      let s = undercover.init(seats(n), seed, { ...undercover.defaultOptions, blank: true, blankGuess: true, holdout: seed % 2 === 0 }, T0), steps = 0
      while (!undercover.result(s)) {
        if (++steps > 600) throw new Error('太久')
        const active = undercover.active(s), seat = active[Math.floor(rng() * active.length)]
        // 投票随机投，别的照托管的来
        const options = seat === undefined ? [] : s.alive.flatMap((a, i) => (a && i !== seat && (!s.tie || s.tie.includes(i)) ? [i] : []))
        const action: UndercoverAction = seat === undefined ? { type: 'time' } : s.phase === 'vote' ? { type: 'vote', target: options.length ? options[Math.floor(rng() * options.length)]! : -1 } : undercover.ai(undercover.view!(s, seat), seat, 'normal', rng)
        s = uc(s, seat ?? 0, action, seat === undefined ? s.endsAt : T0 + 1000).state
        const alive = s.alive.filter(Boolean).length
        expect(alive).toBeGreaterThan(0)
        if (s.winner === null) expect(s.phase).not.toBe('over')
      }
      expect(undercover.result(s)!.winners.length).toBeGreaterThan(0)
    }
  })
})

// ==================== 行动代号 ====================

describe('行动代号：限时', () => {
  const act = (s: CodenamesState, seat: Seat, action: CodenamesAction, now: number, rand = 7) => {
    expect(codenames.validate(s, seat, action, { rand, now }), json(action)).toBeNull()
    return codenames.reduce(s, seat, action, { rand, now })
  }
  const open = (seconds: number, n = 4, seed = 1) => codenames.init(seats(n), seed, { ...codenames.defaultOptions, seconds }, 0)

  it('默认不限；认不出的数字当不限；旧房间没有这一项也不限', () => {
    for (const seconds of [undefined, 0, 45, -90, NaN, Infinity, 'x', null, {}]) {
      const s = codenames.init(seats(4), 1, { aiSpymaster: false, seconds } as never, 0)
      expect([s.seconds, s.endsAt, codenames.deadline!(s)], String(seconds)).toEqual([0, 0, null])
      expect(codenames.validate(s, 0, { type: 'time' }, { rand: 1, now: 9e12 })).toBe('这一局不限时')
    }
    const { seconds: _s, endsAt: _e, ...old } = open(0)
    expect(codenames.deadline!(old as CodenamesState)).toBeNull()
    const next = act(old as CodenamesState, clueGiver(old as CodenamesState)!, { type: 'clue', word: 'zebra', count: 1 }, 5000).state
    expect([next.phase, next.endsAt]).toEqual(['guess', 0])
  })
  it('出线索超时：系统代给一条数字 1 的线索，词合法、指向自己队的词', () => {
    for (const seconds of [90, 180]) for (let seed = 1; seed <= 20; seed++) {
      const s = open(seconds, 4, seed), due = codenames.deadline!(s)!
      expect(due).toEqual({ at: seconds * 1000, seat: 0, action: { type: 'time' } })
      expect(codenames.validate(s, 0, { type: 'time' }, { rand: 1, now: due.at - 1000 })).toBe('时间还没到')
      const { state, events } = act(s, due.seat, due.action, due.at, seed * 31)
      expect(state).toMatchObject({ phase: 'guess', turn: s.turn, left: 2, endsAt: due.at + seconds * 1000 })
      const clue = state.history.at(-1)!
      expect([clue.count, clue.team]).toEqual([1, s.turn])
      expect(codenames.validate(s, clueGiver(s)!, { type: 'clue', word: clue.word, count: 1 }, { rand: 1, now: 0 })).toBeNull()
      expect(events.map((e) => e.type)).toEqual(['late', 'clue'])
    }
  })
  it('猜词超时：翻过就收手，没翻过也换边；翻对了不重新计时', () => {
    const s = open(90), team = s.turn, giver = clueGiver(s)!, agent = giver + 2
    const guess = act(s, giver, { type: 'clue', word: 'zebra', count: 3 }, 10_000).state
    expect(guess.endsAt).toBe(100_000)
    const none = act(guess, 0, { type: 'time' }, 100_000).state
    expect([none.turn, none.phase, none.endsAt]).toEqual([1 - team, 'clue', 190_000])
    const mine = guess.key.findIndex((c) => c === team), one = act(guess, agent, { type: 'flip', at: mine }, 40_000).state
    expect([one.phase, one.endsAt]).toEqual(['guess', 100_000])
    expect(act(act(one, agent, { type: 'mark', at: guess.key.lastIndexOf(team) }, 50_000).state, 0, { type: 'time' }, 100_000).state).toMatchObject({ turn: 1 - team, phase: 'clue' })
  })
  it('队长由系统担任时，超时换边后马上有新线索', () => {
    const s = open(90, 2)
    expect([s.phase, s.endsAt]).toEqual(['guess', 90_000])
    expect(act(s, 0, { type: 'time' }, 90_000).state).toMatchObject({ phase: 'guess', turn: 1 - s.turn, endsAt: 180_000 })
  })
  it('连续四轮没有翻牌暂停，真人恢复后继续超时，隐藏信息照样遮着；各人数三档 AI 都能打完', () => {
    for (const n of [2, 3, 5, 8]) {
      let s = open(90, n)
      let pauses = 0
      for (let i = 0; i < 40; i++) {
        const due = codenames.deadline!(s)!, { state, events } = act(s, due.seat, due.action, due.at, i * 7919)
        for (let seat = 0; seat < n; seat++) if (!state.seats[seat]!.master) { expect(codenames.view!(state, seat).key.every((c, at) => c === null || state.open[at])).toBe(true); expect(json(codenames.viewEvents!(events, seat, state))).not.toMatch(/color|key/) }
        s = state
        if (s.paused) {
          expect(s.history).toHaveLength(4 * ++pauses)
          expect(codenames.deadline!(s)).toBeNull()
          expect(codenames.active(s)).toEqual([])
          const now = due.at + 300_000
          expect(codenames.validate(s, due.seat, due.action, { rand: 1, now })).toMatch(/暂停/)
          s = act(s, i % n, { type: 'resume' }, now).state
          expect(s.endsAt).toBe(now + 90_000)
          expect(s.idleTurns).toBe(0)
        }
      }
      expect(pauses).toBeGreaterThanOrEqual(5)
      expect(s.history.length).toBeGreaterThanOrEqual(20)
    }
    for (const n of [2, 3, 4, 5, 6, 7, 8]) for (const difficulty of LEVELS) playToEnd(codenames, n, { seeds: 2, difficulty, maxSteps: 120, options: { seconds: 180 } })
  })
  it('不限时的对局和原来一步不差', () => {
    const strip = ({ seconds: _s, endsAt: _e, ...rest }: CodenamesState) => rest
    const finals = (seconds: number) => playToEnd(codenames, 4, { seeds: 5, maxSteps: 120, options: { seconds } }).map(strip)
    expect(finals(180)).toEqual(finals(0))
  })
  it('解说三种超时', () => {
    const s = open(90), giver = clueGiver(s)!, guess = act(s, giver, { type: 'clue', word: 'zebra', count: 3 }, 0).state
    const one = act(guess, giver + 2, { type: 'flip', at: guess.key.findIndex((c) => c === s.turn) }, 0).state
    expect([s, guess, one].map((x) => codenamesExplain(x, 0, { type: 'time' }).text)).toEqual(['出线索超时，系统代给一条', '猜词超时，一张没翻就换对方', '猜词超时，就翻到这里'])
  })
})

// ==================== 中国象棋 ====================

describe('中国象棋：让子', () => {
  const ctx = { rand: 1, now: 0 }
  const open = (options: Partial<XiangqiOptions> = {}) => start(xiangqi, 2, options).state
  const go = (s: XiangqiState, from: number, to: number) => { expect(xiangqi.validate(s, s.turn, { type: 'move', from, to }, ctx)).toBeNull(); return xiangqi.reduce(s, s.turn, { type: 'move', from, to }, ctx).state }
  it('红方少的正是那几个子，黑方一个不少', () => {
    const full = opening(), gone = (odds: Odds) => opening(odds).flatMap((piece, at) => (piece === full[at] ? [] : [[at, full[at], piece]]))
    expect(gone('none')).toEqual([])
    // 红方在下，自己的左手边是第 0 列：左车 81、左马 82，右马 88
    expect(gone('horse')).toEqual([[82, 4, 0]])
    expect(gone('horses')).toEqual([[82, 4, 0], [88, 4, 0]])
    expect(gone('rook')).toEqual([[81, 5, 0]])
  })
  it('谁让子谁执红先走，不看「谁执红」；认房主坐的座位', () => {
    for (const red of ['host', 'guest', 'random'] as const) for (const hostSeat of [0, 1]) {
      expect(open({ odds: 'horse', giver: 'host', red, hostSeat })).toMatchObject({ red: hostSeat, turn: hostSeat, odds: 'horse' })
      expect(open({ odds: 'rook', giver: 'guest', red, hostSeat }).red).toBe(1 - hostSeat)
      expect(open({ odds: 'rook', hostSeat }).red).toBe(hostSeat)
    }
    // 不让子时照旧看「谁执红」
    expect(open({ giver: 'guest', red: 'host' })).toEqual(open())
    expect(open({ giver: 'host', red: 'guest' }).red).toBe(1)
  })
  it('认不出的写法当不让；旧对局没有这一项照样能走', () => {
    for (const odds of [undefined, null, 1, true, 'x', '', 'constructor', '__proto__', {}, ['horse']]) expect(open({ odds: odds as never }), String(odds)).toEqual(open())
    const { odds: _odds, ...old } = open()
    for (const level of LEVELS) { const a = xiangqi.ai(old as XiangqiState, 0, level, rngFrom(1)); expect(a).toEqual(xiangqi.ai(open(), 0, level, rngFrom(1))); expect(xiangqi.validate(old as XiangqiState, 0, a, ctx)).toBeNull() }
  })
  it('AI 不照开局库走已经不在的子；三档都给得出合法的第一步', () => {
    for (const odds of ['horse', 'horses', 'rook'] as Odds[]) {
      let s = open({ odds })
      // 走一步谱上的着法，让黑方也面对「谱里有、盘上不一定有」的局面
      for (const level of LEVELS) for (let seed = 1; seed <= 12; seed++) for (const state of [s, go(s, 64, 67)]) {
        const a = xiangqi.ai(state, state.turn, level === 'hard' && seed > 1 ? 'normal' : level, rngFrom(seed))
        expect(xiangqi.validate(state, state.turn, a, ctx), `${odds} ${level}`).toBeNull()
      }
      // 谱上第三步常走左马、右马：接着往下走也一直合法
      s = go(go(s, 64, 67), 7, 24)
      for (let seed = 1; seed <= 12; seed++) expect(xiangqi.validate(s, s.turn, xiangqi.ai(s, s.turn, 'normal', rngFrom(seed)), ctx)).toBeNull()
    }
  })
  it('从实际开局把棋谱走一遍，正好是现在的盘面；悔棋和复盘也对得上', () => {
    for (const odds of ['horse', 'horses', 'rook'] as Odds[]) for (const s of playToEnd(xiangqi, 2, { seeds: 1, difficulty: 'easy', maxSteps: 600, options: { odds } })) {
      expect(s.moves.reduce((b, m) => moved(b, m.from, m.to), opening(odds))).toEqual(s.board)
      expect(s.moves.length).toBeGreaterThan(4)
      expect(repetition(s.board, s.moves).count).toBeGreaterThanOrEqual(1)
    }
  })
  it('三档 AI 在让子局里都打得完；让一个车，差距看得出来', () => {
    for (const odds of ['horse', 'horses', 'rook'] as Odds[]) playToEnd(xiangqi, 2, { seeds: 1, seedFrom: 3, difficulty: 'normal', maxSteps: 600, options: { odds } })
    expect(think(open({ odds: 'rook' }).board, 1, [], { nodes: 20_000, depth: 4, jitter: 0 }, rngFrom(1)).score).toBeLessThan(-500)
    const t = performance.now(); xiangqi.ai(open({ odds: 'horses' }), 0, 'hard', rngFrom(1)); expect(performance.now() - t).toBeLessThan(1500)
  })
  it('让了子的一方不会一开局就答应和棋', () => {
    for (const odds of ['none', 'horse', 'horses', 'rook'] as Odds[]) {
      // 黑方提和，问红方；红方提和，问黑方
      const s = open({ odds }), after = go(s, 64, 67)
      for (const state of [xiangqi.reduce(s, 0, { type: 'offer' }, ctx).state, xiangqi.reduce(after, 1, { type: 'offer' }, ctx).state]) for (const level of LEVELS) expect(xiangqi.ai(state, xiangqi.active(state)[0]!, level, rngFrom(2)), odds).toEqual({ type: 'answer', accept: false })
    }
  })
  it('解说在让子局里照样说得通', () => {
    const s = open({ odds: 'horses' })
    for (const m of legalMoves(s.board, 1)) expect(xiangqiExplain(s, 0, { type: 'move', from: fromOf(m), to: toOf(m) }).text).toMatch(/^[一-龥]{4}/)
  })
})

// ==================== 阿瓦隆 ====================

const SEVEN: Role[] = ['merlin', 'percival', 'loyal', 'loyal', 'assassin', 'morgana', 'oberon']
const viewers = (n: number): Array<Seat | null> => [...Array.from({ length: n }, (_, i) => i), null]
const actx = { rand: 7, now: 1000 }
const av = (s: AvalonState, seat: Seat, action: AvalonAction) => {
  expect(avalon.validate(s, seat, action, actx), json(action)).toBeNull()
  return avalon.reduce(s, seat, action, actx)
}
const setup = (roles: Role[] = SEVEN, extra: Partial<AvalonState> = {}): AvalonState => ({ ...start(avalon, roles.length, { lady: true }, 3).state, roles: [...roles], leader: 0, lady: { held: [roles.length - 1], looks: [] }, ...extra })
/** 全票通过出一次任务，fails 里的人出失败 */
function mission(s: AvalonState, team: Seat[], fails: Seat[] = []) {
  s = av(s, s.leader, { type: 'team', seats: team }).state
  for (const seat of s.roles.keys()) s = av(s, seat, { type: 'vote', ok: true }).state
  for (const seat of [...team].sort((a, b) => a - b)) s = av(s, seat, { type: 'card', ok: !fails.includes(seat) }).state
  return s
}

describe('阿瓦隆：湖中仙女', () => {
  it('7 人以上打开才有，第一位持有者是首任队长的上一座；关着或人数不够时和原来一步不差', () => {
    for (const n of [5, 6, 7, 8, 9, 10]) for (let seed = 1; seed <= 12; seed++) {
      const s = start(avalon, n, { lady: true }, seed).state, plain = start(avalon, n, {}, seed).state
      if (n < 7) expect(s).toEqual(plain)
      else expect(s).toMatchObject({ options: { lady: true }, lady: { held: [(s.leader + n - 1) % n], looks: [] } })
      expect([plain.lady, plain.options.lady]).toEqual([null, false])
      expect({ ...s, options: plain.options, lady: null }).toEqual(plain)
    }
    for (const odd of ['on', 1, {}, null, 'false']) expect(start(avalon, 8, { lady: odd as never }).state.lady, String(odd)).toBeNull()
  })
  it('第 2、3、4 次任务之后各查一次，第 1 次之后不查；查完才换队长、交出令牌', () => {
    let s = mission(setup(), [0, 1])
    expect(s).toMatchObject({ phase: 'team', round: 1, leader: 1 })
    s = mission(s, [0, 1, 4], [4])
    expect(s).toMatchObject({ phase: 'lady', round: 2, leader: 1, team: [], endsAt: 0 })
    expect([avalon.active(s), ladyOf(s), lookable(s)]).toEqual([[6], 6, [0, 1, 2, 3, 4, 5]])
    const { state, events } = av(s, 6, { type: 'look', seat: 4 })
    expect(events).toEqual([{ type: 'look', seat: 6, target: 4 }])
    expect(state).toMatchObject({ phase: 'team', round: 2, leader: 2, rejects: 0, lady: { held: [6, 4], looks: [{ after: 2, by: 6, seat: 4, camp: 'evil' }] } })
    s = mission(state, [0, 1, 2])
    expect([s.phase, avalon.active(s), lookable(s)]).toEqual(['lady', [4], [0, 1, 2, 3, 5]])
    s = mission(av(s, 4, { type: 'look', seat: 0 }).state, [0, 1, 4, 5], [4, 5])
    expect([s.phase, avalon.active(s), lookable(s)]).toEqual(['lady', [0], [1, 2, 3, 5]])
    s = av(s, 0, { type: 'look', seat: 5 }).state
    expect(s.lady).toEqual({ held: [6, 4, 0, 5], looks: [{ after: 2, by: 6, seat: 4, camp: 'evil' }, { after: 3, by: 4, seat: 0, camp: 'good' }, { after: 4, by: 0, seat: 5, camp: 'evil' }] })
    // 第五次任务定胜负，不再查
    expect(mission(s, [0, 1, 2, 3]).phase).toBe('stab')
  })
  it('分出胜负或进入刺杀就不查了；组队限时照样从换队长算起', () => {
    let s = mission(setup(), [0, 1])
    s = av(mission(s, [0, 1, 2]), 6, { type: 'look', seat: 3 }).state
    expect(mission(s, [0, 1, 2]).phase).toBe('stab')
    let bad = mission(setup(), [0, 4], [4])
    bad = av(mission(bad, [0, 1, 4], [4]), 6, { type: 'look', seat: 3 }).state
    expect(mission(bad, [0, 1, 4], [4])).toMatchObject({ phase: 'over', winner: 'evil', cause: 'quests' })
    const timed = mission(mission(setup(SEVEN, { options: { ...start(avalon, 7, { lady: true, seconds: 90 }).state.options } }), [0, 1]), [0, 1, 2])
    expect([timed.phase, avalon.deadline!(timed)]).toEqual(['lady', null])
    expect(avalon.deadline!(av(timed, 6, { type: 'look', seat: 2 }).state)).toMatchObject({ at: 91_000, seat: 2 })
  })
  it('不能查自己、不能查拿过的人，别人不能替他查，残缺动作给出原因', () => {
    const s = mission(mission(setup(), [0, 1]), [0, 1, 2]), why = (seat: Seat, action: unknown, state = s) => avalon.validate(state, seat, action as AvalonAction, actx)
    expect(why(6, { type: 'look', seat: 6 })).toContain('自己')
    expect(why(0, { type: 'look', seat: 1 })).toContain('不在你手里')
    for (const seat of [-1, 7, 0.5, '1', null, undefined, NaN, {}, [1]]) expect(why(6, { type: 'look', seat }), String(seat)).toBe('没有这个人')
    for (const type of ['team', 'vote', 'card', 'stab', 'time']) expect(why(6, { type, seat: 1, seats: [0, 1], ok: true })).toMatch(/[一-龥]/)
    expect(why(6, { type: 'look', seat: 1 }, setup())).toContain('不是用湖中仙女的时候')
    const next = mission(av(s, 6, { type: 'look', seat: 1 }).state, [0, 1, 4], [4])
    expect(why(1, { type: 'look', seat: 6 }, next)).toContain('拿过')
    // 旧房间没有这一项
    const { lady: _lady, ...old } = setup()
    expect(mission(mission(old as AvalonState, [0, 1]), [0, 1, 2]).phase).toBe('team')
    for (const viewer of viewers(7)) expect(avalon.view!(old as AvalonState, viewer).lady).toBeNull()
  })
  it('查出来是好是坏只有他自己看得到：把目标换成另一个阵营，别人的视角、事件、解说、AI 都一样', () => {
    const s = mission(mission(setup(), [0, 1]), [0, 1, 2])
    /** 2 号忠臣和 6 号以外的坏人对调：查 2 号的结果变了，别的公开信息不变 */
    const swap = (state: AvalonState, a: Seat, b: Seat): AvalonState => ({ ...state, roles: state.roles.map((r, i) => state.roles[i === a ? b : i === b ? a : i]!) as Role[] })
    const other = swap(s, 3, 5)
    const x = av(s, 6, { type: 'look', seat: 3 }), y = av(other, 6, { type: 'look', seat: 3 })
    expect([x.state.lady!.looks[0]!.camp, y.state.lady!.looks[0]!.camp]).toEqual(['good', 'evil'])
    expect(avalon.view!(x.state, 6).lady!.looks[0]!.camp).toBe('good')
    // 2 号忠臣看不出 3、5 谁是谁；观战的人也是
    for (const viewer of [2, null]) {
      const a = avalon.view!(x.state, viewer), b = avalon.view!(y.state, viewer)
      expect(json(a)).toBe(json(b))
      expect(a.lady!.looks).toEqual([{ after: 2, by: 6, seat: 3, camp: null }])
      expect(json(avalon.viewEvents!(x.events, viewer, x.state))).toBe(json(avalon.viewEvents!(y.events, viewer, y.state)))
      if (viewer !== null) for (const level of LEVELS) for (let seed = 1; seed <= 5; seed++) expect(avalon.ai(a, viewer, level, rngFrom(seed))).toEqual(avalon.ai(b, viewer, level, rngFrom(seed)))
    }
    // 被查的人自己当然知道自己的阵营，但也只看到「谁查了我」
    expect(avalon.view!(x.state, 3).lady!.looks[0]!.camp).toBeNull()
    expect(checkedBy(avalon.view!(x.state, 3), 6).filter(Boolean)).toEqual([])
    for (const viewer of viewers(7)) for (const from of [avalon.view!(s, viewer), s]) {
      const say = json(avalonExplain(from, 6, { type: 'look', seat: 3 }))
      expect(say).not.toMatch(/好人$|坏人$|忠臣|莫甘娜|是好人|是坏人/)
      if (viewer !== 6) expect(say).toBe(json(avalonExplain(avalon.view!(other, viewer), 6, { type: 'look', seat: 3 })))
    }
    // 终局全部公开
    const end = { ...x.state, phase: 'over' as const, winner: 'good' as const }
    expect(avalon.view!(end, null).lady!.looks[0]!.camp).toBe('good')
  })
  it('打到底：每一步每个视角都看不到别人查的结果；令牌一人只拿一次', () => {
    let looks = 0
    for (const n of [7, 8, 9, 10]) for (const difficulty of LEVELS) for (const s of playToEnd(avalon, n, {
      seeds: difficulty === 'hard' ? 2 : 5, difficulty, maxSteps: 700, options: { lady: true } satisfies Partial<AvalonOptions>,
      check: (state) => {
        const { held, looks: list } = state.lady!
        expect(new Set(held).size).toBe(held.length)
        expect(list.map((l) => l.by)).toEqual(held.slice(0, -1))
        expect(list.map((l) => l.seat)).toEqual(held.slice(1))
        for (const l of list) expect(l.camp).toBe(isEvil(state.roles[l.seat]) ? 'evil' : 'good')
        if (state.phase === 'over') return
        for (const viewer of viewers(n)) for (const l of avalon.view!(state, viewer).lady!.looks) expect(l.camp !== null).toBe(l.by === viewer)
      },
    })) {
      looks += s.lady!.looks.length
      expect(s.lady!.looks.length).toBeLessThanOrEqual(3)
      expect(s.lady!.looks.map((l) => l.after)).toEqual([2, 3, 4].slice(0, s.lady!.looks.length))
      const rows = avalonSummary(s).breakdown!
      expect(rows.at(-1)).toMatchObject({ label: '用湖中仙女查人', plain: true })
      expect(rows.at(-1)!.values.reduce((a, b) => a + b, 0)).toBe(s.lady!.looks.length)
    }
    expect(looks).toBeGreaterThan(60)
    expect(avalonSummary(playToEnd(avalon, 7, { seeds: 1, maxSteps: 700 })[0]!).breakdown!.some((r) => r.label.includes('湖中仙女'))).toBe(false)
  })
  it('AI 会用查到的结果：好人不再带查出来的坏人，查到好人就更放心', () => {
    // 2 号忠臣拿着令牌，第 2 次任务后查 5 号
    const roles: Role[] = ['merlin', 'percival', 'loyal', 'loyal', 'assassin', 'morgana', 'minion']
    const s = av(mission(mission(setup(roles, { lady: { held: [2], looks: [] }, leader: 1 }), [0, 1]), [0, 1, 3]), 2, { type: 'look', seat: 5 }).state
    const lead = { ...s, leader: 2 }, voting = (team: Seat[]) => ({ ...av({ ...s, leader: 0 }, 0, { type: 'team', seats: team }).state })
    expect(checkedBy(avalon.view!(lead, 2), 2)[5]).toBe('evil')
    for (const level of LEVELS) {
      let took = 0, yes = 0
      for (let seed = 1; seed <= 60; seed++) {
        const a = avalon.ai(avalon.view!(lead, 2), 2, level, rngFrom(seed)), v = avalon.ai(avalon.view!(voting([0, 2, 5]), 2), 2, level, rngFrom(seed))
        if (a.type === 'team' && a.seats.includes(5)) took++
        if (v.type === 'vote' && v.ok) yes++
      }
      expect([took, yes < 12], level).toEqual([0, true])
    }
  })
  it('AI 挑人：好人查拿不准的，坏人把令牌留给同伙，不会挑不能查的', () => {
    const s = mission(mission(setup(['merlin', 'percival', 'loyal', 'loyal', 'assassin', 'morgana', 'mordred']), [0, 1]), [0, 1, 2])
    const picks = (holder: Seat, level: Difficulty, held = [holder]) => { const state = { ...s, lady: { held, looks: [] } }; return Array.from({ length: 80 }, (_, seed) => { const a = avalon.ai(avalon.view!(state, holder), holder, level, rngFrom(seed + 1)); expect(avalon.validate(state, holder, a, actx)).toBeNull(); return a.type === 'look' ? a.seat : -1 }) }
    // 梅林看得到 4、5 是坏人，看不到莫德雷德：查还不知道的人才有用
    for (const level of ['normal', 'hard'] as const) expect(picks(0, level).filter((x) => x === 4 || x === 5).length, level).toBeLessThan(level === 'hard' ? 2 : 12)
    // 忠臣不查两次都成功的那几个，去查没露过面的
    expect(picks(3, 'hard').filter((x) => x >= 4).length).toBeGreaterThan(55)
    // 刺客交给莫甘娜或莫德雷德
    for (const level of ['normal', 'hard'] as const) expect(picks(4, level).filter((x) => x === 5 || x === 6).length, level).toBeGreaterThan(55)
    expect(picks(4, 'hard', [5, 6, 4]).every((x) => [0, 1, 2, 3].includes(x))).toBe(true)
    // 轻松档随便挑
    expect(new Set(picks(0, 'easy')).size).toBe(6)
  })
  it('任何人被托管都接得上；单步不慢', () => {
    const s = mission(mission(setup(), [0, 1]), [0, 1, 2])
    for (let holder = 0; holder < 7; holder++) for (const level of LEVELS) { const state = { ...s, lady: { held: [holder], looks: [] } }, t = performance.now(); expect(avalon.validate(state, holder, avalon.ai(avalon.view!(state, holder), holder, level, rngFrom(9)), actx)).toBeNull(); expect(performance.now() - t).toBeLessThan(1500) }
  })
  it('房规说明写清楚人数和次数', () => {
    expect(avalonGame.options.find((o) => o.key === 'lady')!.hint).toContain('7 人以上')
    expect(avalonGame.rules.find((r) => r.title.includes('湖中仙女'))!.items.join()).toMatch(/第 2、3、4 次任务/)
  })
})

describe('阿瓦隆：复盘时选了某人的视角', () => {
  /** 和外壳一样：局面先按他的视角脱敏，动作还是原样 */
  const say = (s: AvalonState, viewer: Seat, seat: Seat, action: AvalonAction) => avalonExplain(avalon.view!(s, viewer), seat, action).text
  it('别人投了什么、交了什么牌、查出来是好是坏都不说；公开的照说，也不会抛错', () => {
    const vote = av(setup(), 0, { type: 'team', seats: [0, 4] }).state
    let quest = vote
    for (const seat of SEVEN.keys()) quest = av(quest, seat, { type: 'vote', ok: true }).state
    const lady = mission(mission(setup(), [0, 1]), [0, 1, 2])
    for (let viewer = 0; viewer < 7; viewer++) for (let seat = 0; seat < 7; seat++) {
      if (viewer === seat) continue
      for (const ok of [true, false]) {
        expect(say(vote, viewer, seat, { type: 'vote', ok })).toBe('投下一票，翻开之前谁也看不到')
        expect(say(quest, viewer, seat, { type: 'card', ok })).toBe('交出一张任务牌')
      }
      expect(say(setup(), viewer, seat, { type: 'team', seats: [1, 2] })).toBe('派 @1、@2 去做任务')
      expect(say(lady, viewer, 6, { type: 'look', seat: 5 })).toBe('用湖中仙女查 @5，查完归他拿着')
      expect(say(lady, viewer, seat, { type: 'time' })).toMatch(/组队超时/)
      expect(say(lady, viewer, 4, { type: 'stab', seat: 0 })).toBe('指认 @0 是梅林')
    }
  })
  it('坏人人数表没动过', () => { expect([5, 6, 7, 8, 9, 10].map(evilOf)).toEqual([2, 2, 3, 3, 3, 4]) })
})
