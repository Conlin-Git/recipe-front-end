import { describe, expect, it } from 'vitest'
import { rngFrom } from '../../src/games/core/rng'
import { engine } from '../../src/games/lasvegas/engine'
import { explain, outlook } from '../../src/games/lasvegas/explain'
import { afterPlacement, BILLS, diceAfter, markSwap, nudgeSources, settleCasino, standing, type LvAction, type LvState } from '../../src/games/lasvegas/rules'
import { playToEnd, start } from './helpers'

const settings = { extVersion: 1, xSmallFirst: 2, xSwapNight: true, xNudge: true } as const
const ctx = { rand: 42, now: 0 }
const invalid = (s: LvState, action: LvAction, seat = s.turn) => engine.validate(s, seat, action, ctx)
const act = (s: LvState, action: LvAction) => {
  expect(invalid(s, action)).toBeNull()
  return engine.reduce(s, s.turn, action, ctx)
}
const move = { type: 'place', face: 5, nudgeFrom: 4 } as const
function night(placed = 2) {
  const s = start(engine, 4, settings).state
  s.turn = 0
  s.round = 2
  s.phase = 'place'
  s.roll = { own: [4, 5], neutral: [5] }
  s.hands[0] = { own: 2, neutral: 1 }
  s.casinos = [9, 9, 7, 1, 5, 8].map((bill, i) => ({
    bills: i === 3 ? [1, 1, 1, 1, 1] : [bill], dice: [0, 0, 0, 0, 0],
    ...(i === 0 || i === 3 ? { smallFirst: true } : {}),
  }))
  s.swap = { pair: markSwap(s.casinos)!, placed }
  return s
}

describe('拉斯维加斯扩展', () => {
  it('只识别版本 1 与合法值，未开启的局面以及牌序不变', () => {
    const plain = start(engine, 3).state
    expect(start(engine, 3, { xNudge: true, xSmallFirst: 2, xSwapNight: true }).state).toEqual(plain)
    expect(start(engine, 3, { ...settings, extVersion: 2 as 1 }).state).toEqual(plain)
    expect(start(engine, 3, { extVersion: 1, xSmallFirst: '2' as unknown as 2, xSwapNight: 1 as unknown as true }).state).toEqual(plain)
    expect(start(engine, 3, { ...settings, chips: false }).state.nudgeLeft).toBeUndefined()
    const s = start(engine, 3, settings).state
    expect(s.deck).toEqual(plain.deck)
    expect(s.casinos.map(c => c.bills)).toEqual(plain.casinos.map(c => c.bills))
    expect(s.first).toBe(plain.first)
    expect(s.swap).toBeUndefined()
    expect(s.smallPlan).toEqual(start(engine, 3, settings).state.smallPlan)
    expect(s.smallPlan?.map(p => new Set(p).size)).toEqual([2, 2, 2, 2])
    for (const seat of [0, null]) {
      const view = engine.view!(s, seat)
      expect(view.deck).toEqual([])
      expect(view).not.toHaveProperty('smallPlan')
      expect(view.casinos.filter(c => c.smallFirst)).toHaveLength(2)
    }
  })

  it('小队先领在同数抵消后才反序，白骰也参与，0 不排', () => {
    const c = { dice: [1, 3, 3, 2], bills: [8, 3] }
    expect(settleCasino(c).pays).toEqual([{ party: 3, bill: 8 }, { party: 0, bill: 3 }])
    expect(settleCasino({ ...c, smallFirst: true })).toMatchObject({ tied: [1, 2], smallFirst: true, pays: [{ party: 0, bill: 8 }, { party: 3, bill: 3 }] })
    expect(standing([0, 0, 2, 1], [6], true).order).toEqual([3, 2])
  })

  it('仅从普通台选票，台号较小者优先，同额不换，换后降序不补钞', () => {
    const s = night()
    const tables = (heads: number[]) => heads.map(v => ({ bills: [v], dice: [] }))
    expect(markSwap(tables([7, 9, 9, 2, 2, 6]))).toEqual([2, 4])
    expect(markSwap(tables([7, 7, 7, 7, 7, 7]))).toBeUndefined()
    expect(s.swap!.pair).toEqual([2, 5])
    s.casinos[4]!.bills = [2, 2, 1]
    expect(afterPlacement(s)[1]!.bills).toEqual([2])
    expect(afterPlacement(s)[4]!.bills).toEqual([9, 2, 1])
    expect(s.casinos[1]!.bills).toEqual([9])
  })

  it('押第三次时借步预览、解说、落骰和换票一致，续局不重复扣款或换票', () => {
    const s = night()
    expect(outlook(s, 0, 5, 4)).toContain('暂拿 9 万')
    expect(explain(s, 0, move).text).toContain('借一颗')
    expect(diceAfter(s, 0, 5, 4)).toEqual([2, 0, 0, 0, 1])
    expect(s.chips[0]).toBe(2)
    const { state, events } = act(s, move)
    expect(events.map(e => e.type)).toEqual(['place', 'swap'])
    expect(state.swap!.placed).toBe(3)
    expect(state.casinos[4]).toMatchObject({ dice: [2, 0, 0, 0, 1], bills: [9], swapped: true })
    expect(state.chips[0]).toBe(1)
    expect(state.nudgeLeft).toEqual([false, true, true, true])
    expect(state.hands[0]).toEqual({ own: 0, neutral: 0 })
    const resume = act(JSON.parse(JSON.stringify(state)), { type: 'roll' }).state
    const next = act(resume, { type: 'place', face: resume.roll!.own[0]! })
    expect(next.events.map(e => e.type)).toEqual(['place'])
    expect(next.state.casinos[4]!.bills).toEqual([9])
    expect(next.state.chips[0]).toBe(1)
  })

  it('跳过不计数，少于三次不换，第三次也是末手时先换后结算', () => {
    const s = night(1)
    expect(act(s, { type: 'pass' }).state.swap!.placed).toBe(1)
    expect(act(s, move).state.casinos[4]!.bills).toEqual([5])
    s.round = 4
    s.hands.slice(1).forEach(h => { h.own = h.neutral = 0 })
    expect(act(s, move).state.wallets[0]).toEqual([5])
    s.swap!.placed = 2
    const { state, events } = act(s, move)
    expect(events.map(e => e.type)).toEqual(['place', 'swap', 'settle', 'over'])
    expect(state.wallets[0]).toEqual([9])
    expect(state.last!.casinos[4]).toMatchObject({ swapped: true, swapWith: 2 })
    expect(state.last!.casinos[0]!.smallFirst).toBe(true)
    s.round = 2
    const next = act(s, move).state
    expect(next.round).toBe(3)
    expect(next.swap).toBeUndefined()
    expect(next.casinos.every(c => !c.swapWith)).toBe(true)
    expect(next.nudgeLeft![0]).toBe(false)
  })

  it('只借相邻普通骰，目标可仅有白骰；白骰或大骰不能借，剩余同点骰留手', () => {
    const s = night()
    for (const from of [null, false, 0, 3, 5, 4.5, '4', 6]) expect(invalid(s, { ...move, nudgeFrom: from as number })).toBeTruthy()
    expect(invalid(s, move, 1)).toBeTruthy()
    expect(invalid(s, { type: 'pass', nudgeFrom: 4 } as LvAction)).toBeTruthy()
    expect(invalid({ ...s, phase: 'roll' }, move)).toBeTruthy()
    expect(invalid({ ...s, chips: [0] }, move)).toBeTruthy()
    expect(invalid({ ...s, nudgeLeft: [false] }, move)).toBeTruthy()
    expect(invalid(s, { ...move, face: 3 })).toBeTruthy()
    s.roll = { own: [1, 6], neutral: [] }
    expect(invalid(s, { ...move, face: 1, nudgeFrom: 6 })).toBeTruthy()
    s.roll = { own: [4], neutral: [5, 6], big: 4 }
    expect(nudgeSources(s, 0, 5)).toEqual([])
    s.roll.own.push(4)
    s.hands[0] = { own: 2, neutral: 2, big: true }
    expect(nudgeSources(s, 0, 5)).toEqual([4])
    expect(act(s, move).state.hands[0]).toEqual({ own: 1, neutral: 1, big: true })
  })

  it('普通和大师能看见借步打破平局的收益', () => {
    const s = night()
    s.hands.slice(1).forEach(h => { h.own = h.neutral = 0 })
    s.casinos[3]!.dice[1] = 1
    s.casinos[4]!.dice[1] = 1
    for (const level of ['normal', 'hard'] as const) {
      expect(engine.ai(engine.view!(s, 0), 0, level, rngFrom(2))).toEqual(move)
    }
  })

  it.each([2, 3, 4, 5])('%i 人扩展全开，四轮完整对局和复算守恒', n => {
    const all = BILLS.flatMap(([value, count]) => Array(count).fill(value))
    playToEnd(engine, n, { seeds: 2, options: { ...settings, big: true }, check: s => {
      const actual = [...s.deck, ...s.discard, ...s.casinos.flatMap(c => c.bills), ...s.wallets.flat()].sort((a, b) => a - b)
      expect(actual).toEqual(all)
      if (s.phase !== 'over') expect(s.casinos.filter(c => c.smallFirst)).toHaveLength(2)
      if (s.swap) expect(s.swap.pair.every(f => !s.casinos[f - 1]!.smallFirst)).toBe(true)
    } })
  })
})
