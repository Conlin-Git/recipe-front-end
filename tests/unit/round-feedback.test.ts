import { it, expect } from 'vitest'
import { start } from './helpers'
import { roundMark } from '../../src/games/shared/roundFeedback'
import { engine as flip } from '../../src/games/tidebag/engine'
import { engine as run } from '../../src/games/burrow/engine'
import { finishRun } from '../../src/games/burrow/preview'
const ctx = { rand: 2134, now: 5 }
it('只有全轮结算才印上 7 连翻的实际增量', () => {
  const s = start(flip, 3).state
  Object.assign(s, { turn: 0, rows: [[1, 2, 3, 15], [], []], status: ['', '停牌', '停牌'], effects: [], dealing: 0 })
  const { state } = flip.reduce(s, 0, { type: 'stay', at: 0 }, ctx)
  expect(roundMark(state, s)).toBe('+12')
  for (const old of [null, state, { ...s, step: -1 }, { ...s, scores: [0] }]) expect(roundMark(state, old)).toBe('')
})

it('六种选手的补给、冲线、缺体力和体力上限与引擎一致', () => {
  const init = start(run, 6).state
  for (const turn of init.runners.keys()) for (const position of [0,9,24,39]) {
    const s = {...init, turn, scores:init.scores.map(() => position), energy:[0,1,2,3,4,5]}
    for (const at of [0,1,2]) {
      if (at > s.energy[turn]!) {
        expect(finishRun(s,at)).toContain('缺')
        continue
      }
      const {state} = run.reduce(s, turn, {type:'run',at},ctx)
      expect(finishRun(s,at)).toContain(' · ' + state.energy[turn] + '力')
      if (state.scores[turn]! >= 40) expect(finishRun(s,at)).toContain('冲线')
    }
  }
})
