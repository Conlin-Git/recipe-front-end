import { expect, it } from 'vitest'
import { engine, SIZE, type GomokuState } from '../../src/games/gomoku/engine'
import { playToEnd, start } from './helpers'

const at = (x: number, y: number) => y * SIZE + x
function script(moves: number[]): GomokuState {
  let s = start(engine, 2, { first: 'host', undo: true }).state
  for (const m of moves) { const seat = s.turn; expect(engine.validate(s, seat, { type: 'place', at: m }, { rand: 1, now: 0 })).toBeNull(); s = engine.reduce(s, seat, { type: 'place', at: m }, { rand: 1, now: 0 }).state }
  return s
}
it('四个方向都能判五连，斜线不会跨行误判', () => {
  const far = [at(0, 14), at(2, 14), at(4, 14), at(6, 14)]
  const lines = [[0, 1, 2, 3, 4].map((i) => at(i, 3)), [0, 1, 2, 3, 4].map((i) => at(9, i)), [0, 1, 2, 3, 4].map((i) => at(i, i)), [0, 1, 2, 3, 4].map((i) => at(10 - i, i))]
  for (const line of lines) expect(script(line.flatMap((m, i) => (i < 4 ? [m, far[i]!] : [m]))).winner).toBe(0)
  // 13、14 与下一行 0、1、2 在数组里相邻，但不是一条线
  const wrap = [at(13, 2), at(14, 2), at(0, 3), at(1, 3), at(2, 3)]
  expect(script(wrap.flatMap((m, i) => (i < 4 ? [m, far[i]!] : [m]))).winner).toBeNull()
})
it('残缺动作给出原因，不抛错', () => {
  const s = start(engine, 2).state
  for (const bad of [null, undefined, 1, 'place', [], {}, { type: 'x' }, { type: 'place' }, { type: 'place', at: '3' }]) for (const seat of [0, 1]) expect(engine.validate(s, seat, bad as never, { rand: 1, now: 0 }), JSON.stringify(bad)).toMatch(/[一-龥]/)
})
it('「房主执黑」认的是房主坐的那个座位', () => {
  const black = (first: 'host' | 'guest', hostSeat?: unknown) => start(engine, 2, { first, hostSeat } as never).state.black
  expect([black('host', 1), black('guest', 1), black('host', 0), black('guest', 0)]).toEqual([1, 0, 0, 1])
  for (const odd of [undefined, null, 2, -1, 0.5, '1', NaN, {}]) expect([black('host', odd), black('guest', odd)], String(odd)).toEqual([0, 1])
})
it('AI 会堵活四前的冲四，也会直接取胜', () => {
  const s = script([at(4, 7), at(3, 7), at(5, 7), at(0, 0), at(6, 7), at(0, 2), at(7, 7)])
  expect(engine.ai(s, 1, 'normal', () => 0.5)).toEqual({ type: 'place', at: at(8, 7) })
  const w = script([at(4, 7), at(3, 7), at(5, 7), at(0, 0), at(6, 7), at(0, 2), at(7, 7), at(14, 14)])
  expect(engine.ai(w, 0, 'hard', () => 0.5)).toEqual({ type: 'place', at: at(8, 7) })
})
it('AI 自对弈能正常结束，且全部动作合法、不修改旧状态', () => {
  for (const level of ['easy', 'normal'] as const) playToEnd(engine, 2, { seeds: 2, difficulty: level, maxSteps: 230 })
})
it('大师级单步不超过 1.5 秒', () => {
  const s = script([at(7, 7), at(8, 8), at(7, 8), at(8, 7), at(6, 6), at(9, 9)])
  const t = performance.now(); engine.ai(s, s.turn, 'hard', () => 0.5); expect(performance.now() - t).toBeLessThan(1500)
})
