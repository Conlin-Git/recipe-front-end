import { expect, it } from 'vitest'
import { playToEnd, start } from './helpers'
import { engine as gomoku } from '../../src/games/gomoku/engine'
import { engine as chess, signals } from '../../src/games/xiangqi/engine'
import { engine as azul } from '../../src/games/azul/engine'
import { MARKER } from '../../src/games/azul/rules'
const g = { extVersion: 1, xStoneRings: 8, xOuterReply: true }
const r = { extVersion: 1, xRiverCommand: 2 }
const p = { extVersion: 1, xPalaceSignal: true }
const a = { extVersion: 1, xWindowBand: 2, xCleanFloor: true }
const ctx = { rand: 1, now: 0 }
it('八处禁点拦截双方，黑方第二子棋距在悔棋后恢复', () => {
  let s = start(gomoku, 2, { ...g, first: 'host', hotseat: true }).state
  expect(s.board.filter(v => !v)).toHaveLength(217)
  const play = (at: number) => ({ type: 'place' as const, at })
  for (const at of [112,113]) s = gomoku.reduce(s, s.turn, play(at), ctx).state
  expect(gomoku.validate(s, 0, play(116), ctx)).toContain('石阵')
  expect(gomoku.validate(s, 0, play(115), ctx)).toContain('四格')
  expect(gomoku.validate(s, 0, play(101), ctx)).toBeNull()
  s = gomoku.reduce(s, 0, play(101), ctx).state
  s = gomoku.reduce(s, 0, { type: 'undo' }, ctx).state
  expect(gomoku.validate(s, 0, play(115), ctx)).toContain('四格')
  expect(start(gomoku, 2, { ...g, extVersion: 2 }).state.stones).toBeUndefined()
})
it('军令在对手应手后判定，将军可阻止，不能和烽火同开', () => {
  const s = start(chess, 2, r).state
  s.board.fill(0)
  s.board[5] = -1
  s.board[85] = 1
  s.board[27] = s.board[29] = 7
  s.board[73] = -5
  s.turn = 1
  expect(chess.reduce(s, 1, {type:'move',from:5,to:14}, ctx).state.over).toEqual({kind:'river',winner:0})
  expect(chess.reduce(s, 1, {type:'move',from:73,to:76}, ctx).state.over).toBeNull()
  const both = start(chess, 2, { ...r, ...p }).state
  expect(both.river || both.palace).toBeFalsy()
})
it('烽火按原兵去重，另一枚抵达才胜', () => {
  const s = start(chess, 2, p).state
  s.board.fill(0)
  s.board[5] = -1
  s.board[85] = 1
  s.board[27] = -7
  s.board[12] = s.board[14] = 7
  s.moves = [{ from: 12, to: 13, piece: 7, taken: 0, check: false, signal: 12, text: '' },{ from: 13, to: 12, piece: 7, taken: 0, check: false, text: '' }]
  const go = (from:number) => chess.reduce(s, 0, {type:'move', from, to:13}, ctx).state
  expect(signals(go(12).moves, 1).size).toBe(1)
  expect(go(14).over?.kind).toBe('signal')
})
it('先铺两行含一次流彩窗，再奖留白，最后扣先手标记', () => {
  const s = start(azul, 2, a).state
  s.factories = [[]]
  s.center = [0]
  const b = s.boards[s.turn]!
  b.lines[1] = {color:0, count:2}
  const take = { type: 'take' as const, color: 0, row: 0, from: -1 }
  const next = () => azul.reduce(s, s.turn, take, ctx).state.boards[s.turn]!
  expect(next()).toMatchObject({score:5,extra:4,lost:1})
  b.floor = [1, MARKER]
  s.marker = false
  expect(next().extra).toBe(2)
})
it('双扩展 AI 自对弈全程合法', () => {
  for (const options of [p,r]) playToEnd(chess, 2, {options, seeds:1,difficulty:'easy'})
  playToEnd(azul, 4, {options:a,seeds:1,difficulty:'hard'})
  playToEnd(gomoku, 2, {options:g,seeds:1,difficulty:'easy'})
})
