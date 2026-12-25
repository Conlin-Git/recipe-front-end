import { describe, expect, it } from 'vitest'
import { rngFrom } from '../../src/games/core/rng'
import type { GameEngine } from '../../src/games/core/types'
import { bestMove, considerDraw, evaluate, LEVELS, think, WIN } from '../../src/games/xiangqi/ai'
import { BOOK } from '../../src/games/xiangqi/book'
import { engine, OFFER_GAP, repetition, sideAt, type Ply, type XiangqiAction, type XiangqiOptions, type XiangqiState } from '../../src/games/xiangqi/engine'
import { explain } from '../../src/games/xiangqi/explain'
import module from '../../src/games/xiangqi/index'
import { checkers, fromOf, inCheck, lead, legalMoves, moved, notation, opening, toOf, whyNot, type Board, type Side } from '../../src/games/xiangqi/rules'
import { playToEnd, start } from './helpers'

const ctx = { rand: 1, now: 0 }
const at = (x: number, y: number) => y * 9 + x
const KINDS = 'KABNRCP'
/** 大写红方、小写黑方，从黑方底线一行行写下来 */
const fen = (text: string): Board => text.split('/').flatMap((row) => [...row].flatMap((c) => {
  if (/\d/.test(c)) return Array<number>(Number(c)).fill(0)
  return [(KINDS.indexOf(c.toUpperCase()) + 1) * (c === c.toUpperCase() ? 1 : -1)]
}))
const setup = (text: string, side: Side = 1, more: Partial<XiangqiState> = {}): XiangqiState => {
  const board = fen(text)
  expect(board).toHaveLength(90)
  // 垫一步「吃过子」的历史：局面不是开局，AI 不会去翻开局库
  const past: Ply = { from: 0, to: 0, piece: -side, taken: side * 7, check: false, text: '' }
  return { ...start(engine, 2).state, board, turn: side > 0 ? 0 : 1, moves: [past], ...more }
}
const go = (s: XiangqiState, from: number, to: number) => {
  const action: XiangqiAction = { type: 'move', from, to }
  expect(engine.validate(s, s.turn, action, ctx)).toBeNull()
  return engine.reduce(s, s.turn, action, ctx)
}
const play = (s: XiangqiState, steps: Array<[number, number]>) => steps.reduce((now, [from, to]) => go(now, from, to).state, s)
const targets = (text: string, from: number, side: Side = 1) => legalMoves(fen(text), side, from).map(toOf).sort((a, b) => a - b)
const cells = (...list: Array<[number, number]>) => list.map(([x, y]) => at(x, y)).sort((a, b) => a - b)

describe('走法', () => {
  it('perft：开局 44 种着法，深度 2 为 1920，深度 3 为 79666', () => {
    const perft = (b: Board, side: Side, depth: number): number => {
      const list = legalMoves(b, side)
      return depth === 1 ? list.length : list.reduce((sum, m) => sum + perft(moved(b, fromOf(m), toOf(m)), -side as Side, depth - 1), 0)
    }
    expect([1, 2, 3].map((d) => perft(opening(), 1, d))).toEqual([44, 1920, 79666])
  })
  it('车：横竖直走，被子挡住就停，能吃到第一个敌子', () => {
    // 车在 (4,5)：上方 (4,3) 是黑卒，左边 (2,5) 是自己的兵
    expect(targets('3k5/9/9/4p4/9/2P1R4/9/9/9/5K3', at(4, 5))).toEqual(cells([4, 3], [4, 4], [3, 5], [5, 5], [6, 5], [7, 5], [8, 5], [4, 6], [4, 7], [4, 8], [4, 9]))
    expect(whyNot(fen('3k5/9/9/4p4/9/2P1R4/9/9/9/5K3'), 1, at(4, 5), at(4, 1))).toBe('车的路上有子挡着')
  })
  it('马：蹩腿的方向跳不过去', () => {
    const free = '3k5/9/9/9/9/4N4/9/9/9/5K3', leg = '3k5/9/9/9/4p4/4N4/9/9/9/5K3'
    expect(targets(free, at(4, 5))).toHaveLength(8)
    expect(targets(leg, at(4, 5))).toEqual(cells([2, 4], [6, 4], [2, 6], [6, 6], [3, 7], [5, 7]))
    expect(whyNot(fen(leg), 1, at(4, 5), at(3, 3))).toBe('马腿被蹩住了，跳不过去')
  })
  it('相：塞眼走不了，也不能过河', () => {
    const text = '3k5/9/9/9/9/2B6/3P5/9/9/5K3'
    expect(targets(text, at(2, 5))).toEqual(cells([0, 7]))
    expect(whyNot(fen(text), 1, at(2, 5), at(4, 7))).toBe('相眼被塞住了，走不过去')
    expect(whyNot(fen(text), 1, at(2, 5), at(4, 3))).toBe('相不能过河')
  })
  it('仕和帅出不了九宫', () => {
    const text = '3k5/9/9/9/9/9/9/5A3/5K3/9'
    expect(targets(text, at(5, 7))).toEqual(cells([4, 8]))
    expect(targets(text, at(5, 8))).toEqual(cells([4, 8], [5, 9]))
    expect(whyNot(fen(text), 1, at(5, 8), at(6, 8))).toMatch('九宫')
    expect(whyNot(fen(text), 1, at(5, 7), at(6, 6))).toMatch('九宫')
  })
  it('炮：平移不能翻子，吃子必须正好隔一个', () => {
    const text = '3k5/9/4n4/4p4/9/4C4/9/9/9/5K3', b = fen(text)
    expect(targets(text, at(4, 5)).filter((t) => t % 9 === 4)).toEqual(cells([4, 2], [4, 4], [4, 6], [4, 7], [4, 8], [4, 9]))
    expect(whyNot(b, 1, at(4, 5), at(4, 3))).toBe('炮要隔一个子才能吃')
    expect(whyNot(b, 1, at(4, 5), at(4, 1))).toBe('炮走空位时，中间不能有子')
    expect(whyNot(fen('3k5/4r4/4n4/4p4/9/4C4/9/9/9/5K3'), 1, at(4, 5), at(4, 1))).toMatch('隔了 2 个子')
  })
  it('兵卒：过河前只能前进，过河后能横走，都不能后退', () => {
    const text = '3k5/9/9/P8/9/9/8P/9/9/5K3', b = fen(text)
    expect(targets(text, at(8, 6))).toEqual(cells([8, 5]))
    expect(targets(text, at(0, 3))).toEqual(cells([0, 2], [1, 3]))
    expect(whyNot(b, 1, at(8, 6), at(7, 6))).toBe('兵过河前只能向前走一格')
    expect(whyNot(b, 1, at(0, 3), at(0, 4))).toBe('兵不能后退')
    expect(targets('3k5/9/9/9/p8/2p6/9/9/9/5K3', at(0, 4), -1)).toEqual(cells([0, 5]))
    expect(targets('3k5/9/9/9/p8/2p6/9/9/9/5K3', at(2, 5), -1)).toEqual(cells([2, 6], [1, 5], [3, 5]))
  })
  it('原因说明与合法着法完全一致', () => {
    const rng = rngFrom(3)
    let s = start(engine, 2).state
    for (let i = 0; i < 60 && !s.over; i++) {
      const side = sideAt(s, s.turn), list = legalMoves(s.board, side), legal = new Set(list)
      if (i % 4 === 0) for (let m = 0; m < 8100; m++) expect(whyNot(s.board, side, fromOf(m), toOf(m)) === null).toBe(legal.has(m))
      const m = list[Math.floor(rng() * list.length)]!
      s = go(s, fromOf(m), toOf(m)).state
    }
  })
})

describe('将军与应将', () => {
  it('将帅不能照面：走开中间唯一的子不合法', () => {
    const b = fen('4k4/9/9/9/9/4N4/9/9/9/4K4')
    expect(whyNot(b, 1, at(4, 5), at(3, 3))).toBe('走了会和对方的将帅照面')
    expect(legalMoves(b, 1, at(4, 5))).toEqual([])
    expect(inCheck(moved(b, at(4, 5), at(3, 3)), 1)).toBe(true)
    // 帅也不能主动走到对脸的竖线上
    expect(whyNot(fen('4k4/9/9/9/9/9/9/9/9/3K5'), 1, at(3, 9), at(4, 9))).toBe('走了会和对方的将帅照面')
  })
  it('走了会露将的子不能动', () => {
    const b = fen('3k5/9/9/9/4r4/9/9/4N4/9/4K4')
    expect(whyNot(b, 1, at(4, 7), at(2, 6))).toBe('走了会被将军')
  })
  it('车、马、炮、兵都能将军；蹩腿和没有炮架时不算', () => {
    const red = (text: string) => inCheck(fen(text), 1)
    expect(red('3k5/9/9/9/4r4/9/9/9/9/4K4')).toBe(true)
    expect(red('3k5/9/9/9/9/9/9/3n5/9/4K4')).toBe(true)
    expect(red('3k5/9/9/9/9/9/9/3n5/3A5/4K4')).toBe(false)
    expect(red('3k5/9/9/4c4/9/4p4/9/9/9/4K4')).toBe(true)
    expect(red('3k5/9/9/4c4/9/9/9/9/9/4K4')).toBe(false)
    expect(red('3k5/9/9/4c4/9/4p4/9/4N4/9/4K4')).toBe(false)
    expect(red('3k5/9/9/9/9/9/9/9/4p4/4K4')).toBe(true)
    expect(red('3k5/9/9/9/9/9/9/9/9/3pK4')).toBe(true)
    // 黑卒走到帅的身后就吃不到了
    expect(red('3k5/9/9/9/9/9/9/9/4K4/4p4')).toBe(false)
  })
  it('应将三种办法：躲、垫、吃；别的着法都不行', () => {
    const s = setup('3k5/9/9/9/9/R3r4/9/9/8P/3AK4')
    const ways = legalMoves(s.board, 1).map((m) => [fromOf(m), toOf(m)])
    expect(ways).toEqual(expect.arrayContaining([[at(0, 5), at(4, 5)], [at(3, 9), at(4, 8)], [at(4, 9), at(5, 9)]]))
    expect(ways).toHaveLength(3)
    expect(whyNot(s.board, 1, at(8, 8), at(8, 7))).toBe('正被将军，这样走解不了')
    const why = (from: number, to: number) => explain(s, 0, { type: 'move', from, to }).why
    expect(why(at(0, 5), at(4, 5))).toMatch('吃掉正在将军的车')
    expect(why(at(3, 9), at(4, 8))).toMatch('垫在中间')
    expect(why(at(4, 9), at(5, 9))).toMatch('挪开')
    // 炮将军时还可以撤掉炮架
    const c = setup('3k5/9/9/4c4/9/9/4N4/9/9/4K4')
    expect(explain(c, 0, { type: 'move', from: at(4, 6), to: at(2, 5) }).why).toMatch('撤掉炮架')
  })
  it('双将：两个子同时将军，事件里标出来', () => {
    const { state, events } = go(setup('4k4/9/9/9/4N4/9/4R4/9/9/3K5'), at(4, 4), at(3, 2))
    expect(checkers(state.board, -1).sort((a, b) => a - b)).toEqual([at(3, 2), at(4, 6)])
    expect(events[0]).toMatchObject({ type: 'move', check: true, double: true })
  })
})

describe('终局', () => {
  it('将死：被将军且无路可走，判负', () => {
    const { state, events } = go(setup('4k4/R8/9/9/9/8R/9/9/9/3K5'), at(8, 5), at(8, 0))
    expect(state.over).toEqual({ kind: 'mate', winner: 0 })
    expect(engine.result(state)).toEqual({ winners: [0], reason: '第 1 回合，红方车一进五绝杀' })
    expect(engine.active(state)).toEqual([])
    expect(events.at(-1)).toMatchObject({ type: 'over', kind: 'mate' })
  })
  it('困毙：没被将军但一步都走不了，同样判负', () => {
    const { state } = go(setup('3k5/9/9/9/9/R8/9/9/9/4K4'), at(0, 5), at(0, 1))
    expect(state.over).toEqual({ kind: 'stale', winner: 0 })
    expect(engine.result(state)!.reason).toMatch('困毙')
  })
  // 黑将在 (3,0) 与 (3,1) 之间躲，红车每步都将军；第四路被红帅看住
  const chase = '9/3k5/R8/9/8p/9/9/9/9/4K4'
  const R0 = at(0, 0), R1 = at(0, 1), K0 = at(3, 0), K1 = at(3, 1)
  it('长将：同一局面第三次出现，一直将军的一方判负', () => {
    const lap: Array<[number, number]> = [[K1, K0], [R1, R0], [K0, K1], [R0, R1]]
    const twice = play(setup(chase), [[at(0, 2), R1], ...lap])
    expect(twice.over).toBeNull()
    const third = play(twice, lap)
    expect(third.over).toEqual({ kind: 'perpetual', winner: 1 })
    expect(engine.result(third)!.reason).toMatch('红方连续长将')
  })
  it('长将：第三次由被将的一方走出来，仍是长将方负', () => {
    const lap: Array<[number, number]> = [[R0, R1], [K1, K0], [R1, R0], [K0, K1]]
    const s = play(setup('R8/3k5/9/9/8p/9/9/9/9/4K4'), [...lap, ...lap])
    expect(s.over).toEqual({ kind: 'perpetual', winner: 1 })
  })
  it('普通三次重复判和；中间插一步不将军的，也不算长将', () => {
    const lap: Array<[number, number]> = [[89, 80], [8, 17], [80, 89], [17, 8]]
    const s = play(start(engine, 2).state, [...lap, ...lap])
    expect(s.over).toEqual({ kind: 'repeat', winner: null })
    expect(engine.result(s)!.winners).toEqual([0, 1])
    const idle: Array<[number, number]> = [[R1, at(0, 2)], [K0, K1], [at(0, 2), R1], [K1, K0]]
    expect(play(setup('3k5/R8/9/9/8p/9/9/9/9/5K3'), [...idle, ...idle]).over).toEqual({ kind: 'repeat', winner: null })
  })
  it('双方都在长将时不判负', () => {
    const board = opening(), ply = (from: number, to: number, piece: number): Ply => ({ from, to, piece, taken: 0, check: true, text: '' })
    const lap = [ply(89, 80, 5), ply(8, 17, -5), ply(80, 89, 5), ply(17, 8, -5)]
    expect(repetition(board, [...lap, ...lap])).toEqual({ count: 3, perpetual: null })
    expect(repetition(board, [...lap, ...lap].map((m, i) => ({ ...m, check: i % 2 === 0 })))).toEqual({ count: 3, perpetual: 'other' })
  })
  it('连续 60 回合没有吃子判和，吃子会重新计数，绝杀优先', () => {
    const text = '3k5/9/9/9/p8/P8/9/9/9/R4K3'
    expect(go(setup(text, 1, { quiet: 118 }), at(0, 9), at(1, 9)).state.over).toBeNull()
    expect(go(setup(text, 1, { quiet: 119 }), at(0, 9), at(1, 9)).state.over).toEqual({ kind: 'quiet', winner: null })
    const taken = go(setup(text, 1, { quiet: 119 }), at(0, 5), at(0, 4)).state
    expect([taken.over, taken.quiet]).toEqual([null, 0])
    expect(go(setup('4k4/R8/9/9/9/8R/9/9/9/3K5', 1, { quiet: 119 }), at(8, 5), at(8, 0)).state.over!.kind).toBe('mate')
  })
  it('双方都没有能过河的子判和', () => {
    const { state } = go(setup('3k5/9/9/9/9/9/9/9/4p4/3A1K3'), at(3, 9), at(4, 8))
    expect(state.over).toEqual({ kind: 'bare', winner: null })
  })
})

describe('中文记谱', () => {
  const read = (text: string, from: [number, number], to: [number, number]) => notation(fen(text), at(...from), at(...to))
  it('红方汉字、黑方阿拉伯数字，从各自右手边数起', () => {
    const b = opening()
    expect([[at(7, 7), at(4, 7)], [at(7, 9), at(6, 7)], [at(8, 9), at(8, 8)], [at(6, 9), at(4, 7)], [at(3, 9), at(4, 8)], [at(4, 9), at(4, 8)], [at(2, 6), at(2, 5)]].map(([f, t]) => notation(b, f!, t!)))
      .toEqual(['炮二平五', '马二进三', '车一进一', '相三进五', '仕六进五', '帅五进一', '兵七进一'])
    expect([[at(7, 0), at(6, 2)], [at(1, 2), at(4, 2)], [at(8, 0), at(8, 1)], [at(6, 3), at(6, 4)], [at(6, 0), at(4, 2)], [at(3, 0), at(4, 1)]].map(([f, t]) => notation(b, f!, t!)))
      .toEqual(['马8进7', '炮2平5', '车9进1', '卒7进1', '象7进5', '士4进5'])
  })
  it('同一路两个车、炮、马用前后区分', () => {
    const rooks = '3k5/9/9/R8/9/9/R8/9/9/5K3'
    expect(read(rooks, [0, 3], [0, 0])).toBe('前车进三')
    expect(read(rooks, [0, 6], [1, 6])).toBe('后车平八')
    const cannons = '3k5/9/4c4/9/9/4c4/9/9/9/5K3'
    expect(read(cannons, [4, 5], [4, 8])).toBe('前炮进3')
    expect(read(cannons, [4, 2], [2, 2])).toBe('后炮平3')
    expect(read('3k5/9/9/4N4/9/4N4/9/9/9/5K3', [4, 3], [2, 2])).toBe('前马进七')
    // 仕相同路不分前后
    expect(read('3k5/9/9/9/9/2B6/9/9/9/2B2K3', [2, 9], [4, 7])).toBe('相七进五')
  })
  it('兵：前后、前中后、四个以上编号、两路各有两个', () => {
    const two = '3k5/9/4P4/4P4/9/9/9/9/9/5K3', three = '3k5/4P4/9/4P4/4P4/9/9/9/9/5K3', four = '3k5/4P4/4P4/4P4/4P4/9/9/9/9/5K3', pairs = '3k5/9/4P1P2/4P1P2/9/9/9/9/9/5K3'
    expect([read(two, [4, 2], [3, 2]), read(two, [4, 3], [5, 3])]).toEqual(['前兵平六', '后兵平四'])
    expect([read(three, [4, 1], [5, 1]), read(three, [4, 3], [5, 3]), read(three, [4, 4], [3, 4])]).toEqual(['前兵平四', '中兵平四', '后兵平六'])
    expect([read(four, [4, 1], [5, 1]), read(four, [4, 4], [5, 4])]).toEqual(['一兵平四', '四兵平四'])
    // 从右路数起、由前到后：三路两个是一二，五路两个是三四
    expect([read(pairs, [6, 2], [7, 2]), read(pairs, [6, 3], [5, 3]), read(pairs, [4, 2], [3, 2]), read(pairs, [4, 3], [3, 3])]).toEqual(['一兵平二', '二兵平四', '三兵平六', '四兵平六'])
  })
  it('过河兵横走与退子', () => {
    expect(read('3k5/9/9/4P4/9/9/9/9/9/5K3', [4, 3], [5, 3])).toBe('兵五平四')
    expect(read('3k5/9/9/9/9/6p2/9/9/9/5K3', [6, 5], [5, 5])).toBe('卒7平6')
    expect(read('3k5/9/9/7R1/9/9/9/9/9/5K3', [7, 3], [7, 9])).toBe('车二退六')
    expect(read('3k5/9/9/9/9/9/6n2/9/9/5K3', [6, 6], [5, 4])).toBe('马7退6')
  })
})

describe('提和、认输与畸形动作', () => {
  const act = (s: XiangqiState, seat: number, action: XiangqiAction) => { expect(engine.validate(s, seat, action, ctx)).toBeNull(); return engine.reduce(s, seat, action, ctx).state }
  it('对方同意才和；不同意就接着下，隔 10 回合才能再提', () => {
    let s = act(start(engine, 2).state, 0, { type: 'offer' })
    expect(engine.active(s)).toEqual([1])
    expect(engine.validate(s, 0, { type: 'move', from: 64, to: 67 }, ctx)).toMatch('等对方答复')
    expect(engine.validate(s, 0, { type: 'answer', accept: true }, ctx)).toBe('要等对方答复')
    expect(engine.result(act(s, 1, { type: 'answer', accept: true }))).toEqual({ winners: [0, 1], reason: '双方同意和棋' })
    s = act(s, 1, { type: 'answer', accept: false })
    expect(engine.active(s)).toEqual([0])
    expect(engine.validate(s, 0, { type: 'offer' }, ctx)).toBe('刚提过和，再走 10 回合才能再提')
    // 对方不受影响
    const after = go(s, 64, 67).state
    expect(engine.validate(after, 1, { type: 'offer' }, ctx)).toBeNull()
    const pad = (n: number): XiangqiState => ({ ...s, moves: Array.from({ length: n }, () => ({ from: 0, to: 1, piece: 5, taken: 1, check: false, text: '' })) })
    expect(engine.validate(pad(OFFER_GAP - 2), 0, { type: 'offer' }, ctx)).toMatch('再走 1 回合')
    expect(engine.validate(pad(OFFER_GAP), 0, { type: 'offer' }, ctx)).toBeNull()
  })
  it('随时可以认输，结束后不能再动', () => {
    const s = act(start(engine, 2).state, 1, { type: 'resign' })
    expect(engine.result(s)).toEqual({ winners: [0], reason: '黑方认输' })
    expect(engine.validate(s, 0, { type: 'move', from: 64, to: 67 }, ctx)).toBe('对局已经结束')
  })
  it('AI 按局面回应提和：优势时拒绝，劣势时接受', () => {
    const rich = fen('3k5/9/9/9/9/9/9/R8/9/3K1R3'), rng = rngFrom(1)
    expect(considerDraw(rich, -1, [], 0, rng)).toBe(false)
    expect(considerDraw(rich, 1, [], 0, rng)).toBe(true)
    expect(considerDraw(opening(), 1, [], 0, rng)).toBe(false)
    const s = act(start(engine, 2).state, 0, { type: 'offer' })
    for (const level of ['easy', 'normal', 'hard'] as const) expect(engine.ai(s, 1, level, rng)).toEqual({ type: 'answer', accept: false })
  })
  it('畸形动作一律给出原因，不抛错', () => {
    const fresh = start(engine, 2).state, asked = act(fresh, 0, { type: 'offer' })
    const junk = [null, undefined, 1, 'move', [], {}, { type: 'fly' }, { type: 'move' }, { type: 'move', from: 64 }, { type: 'move', from: 64.5, to: 67 }, { type: 'move', from: -1, to: 3 }, { type: 'move', from: 64, to: 90 }, { type: 'move', from: '64', to: '67' }, { type: 'move', from: null, to: null }, { type: 'move', from: NaN, to: 1 }, { type: 'move', from: [64], to: 67 }, { type: 'answer' }, { type: 'answer', accept: 'yes' }]
    for (const s of [fresh, asked]) for (const seat of [0, 1, 5]) for (const a of junk) expect(engine.validate(s, seat, a as never, ctx)).toMatch(/[一-龥]/)
  })
  it('房规决定谁执红，默认房主', () => {
    const red = (options: Partial<XiangqiOptions>, seed = 1) => start(engine, 2, options, seed).state.red
    expect([red({}), red({ red: 'host' }), red({ red: 'guest' })]).toEqual([0, 0, 1])
    expect(new Set(Array.from({ length: 20 }, (_, i) => red({ red: 'random' }, i)))).toEqual(new Set([0, 1]))
    // 房主不一定坐一号座；单机和旧房间没记，当成一号座
    expect([red({ red: 'host', hostSeat: 1 }), red({ red: 'guest', hostSeat: 1 })]).toEqual([1, 0])
    for (const odd of [undefined, null, 2, -1, 0.5, '1', NaN]) expect([red({ hostSeat: odd as never }), red({ red: 'guest', hostSeat: odd as never })], String(odd)).toEqual([0, 1])
    const s = start(engine, 2, { red: 'guest' }).state
    expect([engine.active(s), engine.score!(s, 0), engine.score!(s, 1)]).toEqual([[1], '黑方', '红方'])
  })
})

describe('AI', () => {
  const levels = ['easy', 'normal', 'hard'] as const
  it('开局库每条线都合法', () => {
    for (const line of BOOK) line.reduce((s, m) => go(s, fromOf(m), toOf(m)).state, start(engine, 2).state)
  })
  it('估值左右、红黑对称', () => {
    const b = fen('2bak4/4a4/2n1b4/p3p1p1p/2p2n3/6P2/P1P1P3P/2N1C1N2/9/R1BAKAB1R')
    const mirror = b.map((_, i) => b[i - (i % 9) + 8 - (i % 9)]!), swap = b.map((_, i) => (b[89 - i] ? -b[89 - i]! : 0))
    expect(evaluate(mirror)).toBe(evaluate(b))
    expect(evaluate(swap) + evaluate(b)).toBe(0)
    expect(evaluate(opening())).toBe(0)
    expect(lead(opening(), 1)).toBe(0)
  })
  it('一步杀：三档都能找到', () => {
    // 双车错、马后炮、黑方双车
    const boards: Array<[string, Side]> = [['4k4/R8/9/9/9/8R/9/9/9/3K5', 1], ['4k4/9/4N4/9/9/9/9/7C1/9/3K5', 1], ['3k5/9/9/9/9/9/9/8r/r8/4K4', -1]]
    for (const [text, side] of boards) {
      const s = setup(text, side), mates = legalMoves(s.board, side).filter((m) => !legalMoves(moved(s.board, fromOf(m), toOf(m)), -side as Side).length)
      expect(mates.length).toBeGreaterThan(0)
      for (const level of levels) for (let seed = 0; seed < 4; seed++) {
        const a = engine.ai(s, s.turn, level, rngFrom(seed)) as { from: number; to: number }
        expect(go(s, a.from, a.to).state.over?.winner, `${text} ${level}`).toBe(s.turn)
      }
    }
  })
  it('两步杀：对方怎么应都能杀', () => {
    const boards: Array<[string, Side]> = [
      ['4k4/9/9/9/9/R7p/8R/9/9/3K5', 1], ['3k5/9/9/8P/r8/8r/9/9/9/4K4', -1],
      // 实战中盘：车杀士、马卧槽、双车弃一
      ['3a1kb2/2N1a4/4b4/4PnP2/9/5R3/P4cr2/4B4/4A4/2BK1AC2', 1], ['3R1a3/3R5/n3k1cr1/p3C1p2/7n1/6P2/P1P1N3P/6N2/9/2BAKAB2', 1], ['2Ca5/4ak3/nr6b/4p1R1p/2P6/P1C6/4c2rP/N3B4/4A4/2BAK1R2', 1],
    ]
    for (const [text, side] of boards) {
      const s = setup(text, side), me = s.turn
      for (const level of ['normal', 'hard'] as const) {
        const a = engine.ai(s, me, level, rngFrom(2)) as { from: number; to: number }, next = go(s, a.from, a.to).state
        expect(next.over).toBeNull()
        for (const reply of legalMoves(next.board, -side as Side)) {
          const then = go(next, fromOf(reply), toOf(reply)).state, b = engine.ai(then, me, level, rngFrom(3)) as { from: number; to: number }
          expect(go(then, b.from, b.to).state.over?.winner, `${text} ${level} 应 ${notation(next.board, fromOf(reply), toOf(reply))}`).toBe(me)
        }
      }
    }
  })
  it('普通和大师不会白送子', () => {
    const quick = { nodes: 8000, depth: 4, jitter: 0 }
    for (let seed = 1; seed <= 4; seed++) {
      const rng = rngFrom(seed)
      let s = start(engine, 2).state
      for (let i = 0; i < 30 && !s.over; i++) { const a = engine.ai(s, s.turn, 'easy', rng) as { from: number; to: number }; s = go(s, a.from, a.to).state }
      if (s.over) continue
      const side = sideAt(s, s.turn), before = think(s.board, side, s.moves, quick, rng).score
      for (const level of ['normal', 'hard'] as const) {
        const { from, to } = bestMove(s.board, side, s.moves, level === 'hard' ? { ...LEVELS.hard, nodes: 60_000 } : LEVELS[level], rng), next = go(s, from, to).state
        if (next.over) continue
        expect(-think(next.board, -side as Side, next.moves, quick, rng).score, `种子 ${seed} ${level} ${next.moves.at(-1)!.text}`).toBeGreaterThan(before - 160)
      }
    }
  })
  it('能赢时不会走成长将判负', () => {
    // 红车已经连将两轮，再将一轮就输；AI 要换别的走法
    const lap: Array<[number, number]> = [[at(3, 1), at(3, 0)], [at(0, 1), at(0, 0)], [at(3, 0), at(3, 1)], [at(0, 0), at(0, 1)]]
    let s = play(setup('9/3k5/R8/9/8p/9/9/9/9/4K4'), [[at(0, 2), at(0, 1)], ...lap, [at(3, 1), at(3, 0)]])
    for (let i = 0; i < 12 && !s.over; i++) {
      const a = engine.ai(s, s.turn, s.turn === 0 ? 'hard' : 'easy', rngFrom(i)) as { from: number; to: number }
      s = go(s, a.from, a.to).state
    }
    expect(s.over?.kind).not.toBe('perpetual')
  }, 20_000)
  it('同样的局面和随机数给出同一步，大师不超节点上限', () => {
    const s = play(start(engine, 2).state, [[64, 67], [7, 24], [82, 63], [1, 20]])
    expect(engine.ai(s, 0, 'normal', rngFrom(9))).toEqual(engine.ai(s, 0, 'normal', rngFrom(9)))
    const t = performance.now(), thought = think(s.board, 1, s.moves, LEVELS.hard, rngFrom(1))
    expect(thought.nodes).toBeLessThanOrEqual(LEVELS.hard.nodes)
    expect(thought.depth).toBeGreaterThanOrEqual(5)
    expect(Math.abs(thought.score)).toBeLessThan(WIN)
    // 正常约 0.3 秒；门槛放宽是给并行跑测试时抢 CPU 留余地
    expect(performance.now() - t).toBeLessThan(2500)
  })
  /** 大师只给五十分之一的思考量，已经足够压过轻松；满额对局太慢，不放在单测里 */
  const thrifty = { ...LEVELS.hard, nodes: 8000 }
  it('大师对轻松：先后手各半，至少赢九成', () => {
    let wins = 0
    const games = 10
    for (let g = 0; g < games; g++) {
      const rng = rngFrom(500 + g), master = g % 2
      let s = start(engine, 2).state
      while (!s.over) { const m = bestMove(s.board, sideAt(s, s.turn), s.moves, s.turn === master ? thrifty : LEVELS.easy, rng); s = go(s, m.from, m.to).state }
      if (s.over.winner === master) wins++
    }
    expect(wins).toBeGreaterThanOrEqual(9)
  }, 30_000)
  it('三档自对弈都能正常结束，每一步解说都完整', () => {
    const master: GameEngine<XiangqiState, XiangqiAction, XiangqiOptions> = { ...engine, ai: (s, seat, _, rng) => ({ type: 'move', ...bestMove(s.board, sideAt(s, seat), s.moves, { ...LEVELS.hard, nodes: 6000 }, rng) }) }
    const seen = new Set<string>()
    const run = (e: typeof engine, difficulty: 'easy' | 'normal' | 'hard', seeds: number) => {
      let previous = start(engine, 2).state
      const finals = playToEnd(e, 2, { seeds, difficulty, maxSteps: 1500, check(next, action) {
        if (next.moves.length === 1) previous = start(engine, 2).state
        const told = explain(previous, previous.turn, action), text = JSON.stringify(told)
        expect(text).not.toMatch(/undefined|NaN|null/)
        expect(told.why).toBeTruthy()
        expect(told.text.startsWith(next.moves.at(-1)!.text)).toBe(true)
        seen.add(told.why!)
        previous = next
      } })
      for (const s of finals) {
        expect(engine.result(s)!.reason).toMatch(/[一-龥]/)
        expect(JSON.stringify(s).length).toBeLessThan(40_000)
        const { breakdown } = module.summarize(s)
        expect(breakdown!.every((row) => row.plain && row.values.length === 2 && row.values.every(Number.isFinite))).toBe(true)
        expect(breakdown![1]!.values[0]! + breakdown![1]!.values[1]!).toBe(s.moves.filter((m) => m.taken).length)
      }
    }
    run(engine, 'easy', 3)
    run(engine, 'normal', 2)
    run(master, 'hard', 2)
    // 用意不是千篇一律
    expect(seen.size).toBeGreaterThan(15)
  }, 30_000)
  it('解说：提和、答复、认输、吃子与绝杀', () => {
    const s = setup('4k4/R8/9/9/9/8R/9/9/9/3K5')
    expect(explain(s, 0, { type: 'move', from: at(8, 5), to: at(8, 0) }).text).toBe('车一进五，绝杀')
    const all: XiangqiAction[] = [{ type: 'offer' }, { type: 'answer', accept: true }, { type: 'answer', accept: false }, { type: 'resign' }]
    for (const a of all) expect(explain(s, 0, a).text).toMatch(/[一-龥]/)
    const eat = explain(setup('3k5/9/9/4p4/9/4R4/9/9/9/5K3'), 0, { type: 'move', from: at(4, 5), to: at(4, 3) })
    expect(eat.text).toBe('车五进二，吃掉对方的卒')
    expect(eat.targets).toEqual(['.xq [data-at="49"]', '.xq [data-at="31"]'])
  })
})
