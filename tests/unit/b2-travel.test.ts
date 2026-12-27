import { describe, expect, it } from 'vitest'
import { engine as tide, CHANCE, DOUBLE, FREEZE, stopScore, roundScore } from '../../src/games/tidebag/engine'
import { engine as ridge, campHeight, top } from '../../src/games/ridge/engine'
import { campHint } from '../../src/games/ridge/preview'
import { engine as relay, canWind, route } from '../../src/games/burrow/engine'
import { move } from '../../src/games/shared/round'
import { seats, playToEnd } from './helpers'

const opts = { extVersion: 1, xFourStop: 6, xRiskChance: true, xRidgeCamp: true, xRerollRoute: 2, xBendStop: true, xSlipstream: 2 }
const ctx = { now: 0, rand: 25 }
describe('经营竞速 · 三趟冒险', () => {
  it('舍盾要牌后四张小满，两项都不翻倍，冻结不计停牌奖励', () => {
    const s = tide.init(seats(3), 5, opts, 0)
    Object.assign(s, { rows: [[0, 7, 11, DOUBLE, CHANCE], [3], [6]], status: ['', '', ''], effects: [], dealing: 0, turn: 0, cursor: 0, pile: [6, 4] })
    const a = tide.reduce(s, 0, move('risk'), ctx).state
    expect(roundScore(a, 0)).toBe(50)
    expect(stopScore(a, 0)).toBe(56)
    expect(tide.reduce({ ...a, turn: 0 }, 0, move('stay'), ctx).state.news).toContain('56 分')
    const freeze = tide.reduce({ ...a, effects: [{ card: FREEZE, owner: 1 }] }, 1, move('target', 0), ctx).state
    expect(roundScore(freeze, 0)).toBe(50)
    expect(tide.validate({ ...a, turn: 0, rows: [[0, CHANCE], [3], [6]] }, 0, move('risk'), ctx)).toBeTruthy()
    const loss = tide.reduce({ ...a, turn: 0, pile: [4] }, 0, move('hit'), ctx).state
    expect(roundScore(loss, 0)).toBe(0)
    expect(tide.reduce({ ...s, pile: [13] }, 0, move('risk'), ctx).state.risk?.[0]).toBe(0)
  })
  it('改道仅限有配对时，单道扎营加一步可到顶，试图开第二道后失去加步', () => {
    const s = ridge.init(seats(2), 2, opts, 0)
    expect(ridge.validate(s, 0, move('reroll'), ctx)).toBeTruthy()
    s.dice = [1, 1, 1, 1]
    const a = ridge.reduce(s, 0, move('climb'), ctx).state
    expect(campHint(a)).toContain('可锁定')
    expect(campHeight(a, 2)).toBe(top(2))
    expect(ridge.reduce(a, 0, move('camp'), ctx).state.owners[2]).toBe(0)
    a.progress[5] = 1
    expect(campHeight(a, 2)).toBe(2)
    a.dice = [2, 2, 3, 3]
    const b = ridge.reduce(a, 0, move('reroll'), ctx).state
    expect(b.rerolls?.[0]).toBe(1)
    expect(b.progress).toEqual(a.progress)
    const blocked = ridge.init(seats(2), 2, opts, 0)
    blocked.progress[2] = top(2)
    blocked.progress[3] = top(3)
    blocked.progress[4] = top(4) - 1
    blocked.dice = [2, 2, 2, 2]
    const failed = ridge.reduce(blocked, 0, move('reroll'), { ...ctx, rand: 5 }).state
    expect(failed.rerolls?.[0]).toBe(1)
    expect(failed.progress.every(x => !x)).toBe(true)
  })
  it('冲刺不停，借风按轮初资格判定，跟跑仅扣一力', () => {
    const s = { ...relay.init(seats(3), 5, opts, 0), scores: [18, 14, 14], energy: [2, 3, 1], runners: [2, 0, 1], pace: 2 }
    expect(route(s, 0, 2).left).toBe(0)
    const a = relay.reduce(s, 0, move('run', 2), ctx).state
    expect(canWind(a, 1)).toBe(false)
    const b = relay.reduce({ ...a, turn: 2 }, 2, move('run', 0), ctx).state
    expect(canWind(b, 1)).toBe(true)
    b.turn = 1
    const c = relay.reduce(b, 1, move('wind', 1), ctx).state
    expect(c.energy[1]).toBe(route(b, 1, 1, true).left)
    expect(canWind(c, 1)).toBe(false)
  })
  it('扩展开启可完整对局，缺版本仍走经典规则', () => {
    for (const engine of [tide, ridge, relay]) {
      expect(engine.init(seats(3), 73, { ...opts, extVersion: 2 }, 0)).toEqual(engine.init(seats(3), 73, {}, 0))
    }
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      playToEnd(tide, 6, { options: opts, difficulty })
      playToEnd(ridge, 4, { options: opts, difficulty })
      playToEnd(relay, 6, { options: opts, difficulty })
    }
  })
})
