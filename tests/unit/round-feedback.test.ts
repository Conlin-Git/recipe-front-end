import { it, expect } from 'vitest'
import { start } from './helpers'
import { roundMark } from '../../src/games/shared/roundFeedback'
import { engine as boat } from '../../src/games/tidebag/engine'
import { engine as climb } from '../../src/games/ridge/engine'
import { engine as run } from '../../src/games/burrow/engine'
import { voyageHint } from '../../src/games/tidebag/preview'
import { campHeight, routeHint } from '../../src/games/ridge/preview'
import { finishRun } from '../../src/games/burrow/preview'
const ctx = { rand: 2134, now: 5 }

it('相同贝号只计一次，浮标可抵一次，回港后只印上真实增量', () => {
  const s = { ...start(boat, 3).state, shells: [1,1,2,4,5], cargo: 21 }
  expect(voyageHint(s)).toContain('4/6')
  expect(voyageHint(s)).toContain('奖 8')
  expect(voyageHint({ ...s, buoy: true })).toContain('浮标挡一次')
  const { state } = boat.reduce(s, 0, {type: 'dock', at: 0}, ctx)
  expect(roundMark(state, s)).toBe('+21')
  for (const old of [null, state, { ...s, step: -1 }, { ...s, scores: [0] }]) {
    expect(roundMark(state, old)).toBe('')
  }
})

it('跨索道、同奇偶和登顶预览与实际路线一致', () => {
  const init = start(climb, 2).state
  for (const height of [0,10,12,20,33,35,39]) {
    const s = { ...init, scores:[height, 4], pitch: 2, risk: 3 }
    const camp = climb.reduce(s, 0, {type: 'camp', at: 0}, ctx)
    expect(campHeight(s)).toBe(camp.state.scores[0])
    for (const x of [1,2,5,6]) {
      const {state} = climb.reduce({...s, dice:[x,3]}, 0, {type:'climb', at:0}, ctx)
      expect(routeHint(s, x)).toBe(state.end ? '登顶' : (height + state.pitch) + ' 米 · 风 ' + state.risk)
    }
  }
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
