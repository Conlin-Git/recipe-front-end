import { describe, expect, it } from 'vitest'
import { engine as relay, pair } from '../../src/games/relay/engine'
import { engine as lanterns, twins } from '../../src/games/lanterns/engine'
import { engine as holdem } from '../../src/games/holdem/engine'
import { deal } from '../../src/games/holdem/rules'
import { rngFrom } from '../../src/games/core/rng'
import { extensionFields, normalizeRoomOptions, extensionError } from '../../src/games/core/extensions'
import { move } from '../../src/games/shared/round'
import { seats, playToEnd } from './helpers'

const ctx = { now: 1, rand: 3 }
const wires = { extVersion: 1, xDoubleReport: true, xPriorityRow: true }
const lamps = { extVersion: 1, xTwinNote: true, xWishBonus: 2 }
const cards = { ...holdem.defaultOptions, extVersion: 1, xOpenEvery: 3, xBetClock: 2, clock: 20 }

describe('扩展开关和对局边界', () => {
  it('缺省不改经典配置，数字不可用字符串替代，双向互斥不接受同时开启', () => {
    expect(normalizeRoomOptions('relay', { tight: false, xDoubleReport: false })).toEqual({ tight: false })
    expect(extensionError('xiangqi', { extVersion: 1, xRiverCommand: 2, xPalaceSignal: true }, {})).toBeTruthy()
    expect(extensionError('xiangqi', { extVersion: 1, xRiverCommand: 2 }, {})).toBeNull()
    expect(extensionError('soup', { extVersion: 1, xQuestions: '12', xRefund: true }, {})).toBeTruthy()
    expect(extensionError('soup', { extVersion: 1, xQuestions: 12, xRefund: true }, {})).toBeNull()
    expect(extensionError('holdem', { ...cards, clock: '20' }, holdem.defaultOptions)).toBeTruthy()
    expect(extensionFields('constructor')).toEqual([])
  })
  it('并线放弃双探测，不能重复标记，优先排只在首次匹配时返引信', () => {
    const s = relay.init(seats(3), 12, wires, 0)
    const one = move('share', s.wires.findIndex(w => w.owner === 0))
    expect(relay.validate(s, 0, one, ctx)).toBeNull()
    const t = relay.reduce(s, 0, one, ctx).state
    expect(t.detector[0]).toBe(false)
    expect(t.turn).toBe(0)
    expect(relay.validate(t, 0, move('mark', one.at), ctx)).toBeTruthy()
    expect(relay.validate(t, 0, one, ctx)).toBeTruthy()
    expect(relay.view!(t, null).wires.filter(w => w.value > 0)).toHaveLength(1)
    t.marking = false
    const i = t.wires.findIndex(w => !w.owner && t.wires.some(v => v.owner && v.value === w.value))
    const j = t.wires.findIndex(w => w.owner && w.value === t.wires[i]!.value)
    t.priority = t.wires[j]!.rack
    expect(relay.validate(t, 0, pair(i, j), ctx)).toBeNull()
    const u = relay.reduce(t, 0, pair(i, j), ctx).state
    expect(u.returned).toBe(true)
    expect(u.lives).toBe(t.lives + 1)
    expect(u.priority).toBeUndefined()
  })
  it('并蒂扣三油，未标注的心愿可改为加彩，个人视角不显示自己的暗灯', () => {
    const s = lanterns.init(seats(3), 42, lamps, 0)
    const a = twins(s, 0).find(m => m.at === 3)!
    expect(lanterns.validate({ ...s, oil: 2 }, 0, a, ctx)).toBeTruthy()
    const t = lanterns.reduce(s, 0, a, ctx).state
    expect(t.oil).toBe(1)
    expect(t.notes[1]![0]).toBe(-1)
    expect(t.notes[1]!.slice(1)).toEqual(s.hands[1]!.slice(1))
    expect(lanterns.view!(t, 1).hands[1]).toEqual([-1, -1, -1])
    t.wish = t.hands[1]![0]!
    expect(lanterns.validate(t, 1, move('bonus', 3 + t.wish), ctx)).toBeTruthy()
    expect(lanterns.validate(t, 1, move('bonus', t.wish), ctx)).toBeNull()
    const u = lanterns.reduce(t, 1, move('bonus', t.wish), ctx).state
    expect(u.scores).toEqual([5, 5, 5])
    expect(u.oil).toBe(t.oil)
  })
  it('半明局仅公开第一张，下一手清除，借时不能重复或超时', () => {
    const s = holdem.init(seats(3), 1, cards, 0)
    expect(s.players[0]!.openCard).toBeUndefined()
    s.hand = 2
    deal(s, rngFrom(1), 0, [])
    const spec = holdem.view!(s, null)
    expect(spec.players.every((p, i) => p.openCard === s.players[i]!.cards[0] && !p.cards.length)).toBe(true)
    const a = { type: 'borrow' } as const
    expect(holdem.validate(s, s.turn, a, { ...ctx, now: s.dueAt! })).toBeTruthy()
    expect(holdem.validate(s, s.turn, a, ctx)).toBeNull()
    const t = holdem.reduce(s, s.turn, a, ctx).state
    expect(t.dueAt).toBe(s.dueAt! + 10000)
    expect(holdem.validate(t, s.turn, a, ctx)).toBeTruthy()
    t.bank!.debt.fill(true)
    deal(t, rngFrom(3), 0, [])
    expect(t.players.every(p => p.openCard == null)).toBe(true)
    expect(t.bank!.repaying).toBe(true)
    expect(t.dueAt).toBe(12500)
    expect(holdem.validate(t, t.turn, a, ctx)).toBeTruthy()
  })
  it('扩展局 AI 可以仅凭脱敏视图完成对局', () => {
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      playToEnd(relay, 3, { options: wires, difficulty })
      playToEnd(lanterns, 5, { options: lamps, difficulty })
      playToEnd(holdem, 3, { options: cards, difficulty, seeds: 1 })
    }
  })
})
