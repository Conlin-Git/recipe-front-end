import { describe, expect, it } from 'vitest'
import { isCustom, loadGame } from '../../src/games/core/registry'
import { gameById } from '../../src/games/catalog'
import { engine as guandan } from '../../src/games/guandan/engine'
import { identify, beats } from '../../src/games/guandan/cards'
import { engine as relay } from '../../src/games/relay/engine'
import { engine as lanterns } from '../../src/games/lanterns/engine'
import { engine as werewolf, targets } from '../../src/games/werewolf/engine'
import { playToEnd, start } from './helpers'

const kinds = [
  'tidebag',
  'relay',
  'lanterns',
  'werewolf',
  'guandan',
  'ridge',
  'tinfort',
  'valley',
  'burrow',
  'nightfair',
] as const
const ctx = { rand: 34, now: 10 }
describe.each(kinds)('%s', (id) => {
  it('最少和最多人数的各档 AI 都能用自己的视角走到结算，动作可重放', async () => {
    const game = await loadGame(id)
    if (isCustom(game)) throw Error(id)
    expect(game.landscape).toBe(true)
    const { engine } = game
    const { players } = gameById(id)!
    for (const n of new Set(players)) {
      const { state } = start(engine, n)
      for (const move of [null, {}, { type: 'bad', at: 0 }, { type: 'play', at: 1.2 }]) {
        expect(engine.validate(state, 0, move, ctx)).toBeTruthy()
      }
      for (const difficulty of ['easy', 'normal', 'hard'] as const) {
        const [end] = playToEnd(engine, n, { seeds: 1, difficulty })
        expect(engine.validate(end, 0, { type: 'play', at: 0 }, ctx)).toBeTruthy()
        expect(engine.result(end)!.scores!.every(Number.isFinite)).toBe(true)
      }
    }
  }, 15000)
})
it('线索只发给持有者，四行全部排完共同获胜', () => {
  let { state } = start(relay, 5)
  for (const p of [null, 0, 2]) {
    const v = relay.view!(state, p)
    expect(v.code).toEqual([])
    v.clues.forEach((r, i) => expect(r).toEqual(i === p ? state.clues[i] : []))
  }
  for (let i = 0; i < 4; i++) {
    const action = { type: 'cut', at: i * 4 + state.code[i]! }
    expect(relay.validate(state, i, action, ctx)).toBeNull()
    state = relay.reduce(state, i, action, ctx).state
  }
  expect(state.end).toMatchObject({ cooperative: true, winners: [0, 1, 2, 3, 4] })
})
it('灯谜不泄露自己的花色，发出和标记的花色才公开', () => {
  const { state } = start(lanterns, 3)
  const seat = lanterns.view!(state, 0)
  expect(seat.hands[0]).toEqual([-1, -1, -1])
  expect(seat.hands[1]).toEqual(state.hands[1])
  expect(
    lanterns.view!(state, null)
      .hands.flat()
      .every((c) => c === -1),
  ).toBe(true)
  const after = lanterns.reduce(state, 0, { type: 'note', at: 3 }, ctx).state
  expect(lanterns.view!(after, 1).notes[1]![0]).toBe(state.hands[1]![0])
  expect(lanterns.validate(after, 1, { type: 'note', at: 3 }, ctx)).toBeTruthy()
})
it('夜里只有狼人互认，守卫成功后不能连守，预言家的查验只有本人可见', () => {
  let { state } = start(werewolf, 10)
  const wolf = state.roles.indexOf('狼人'),
    seer = state.roles.indexOf('预言家'),
    guard = state.roles.indexOf('守卫')
  expect(werewolf.view!(state, null).roles.every((x) => x === '未知')).toBe(true)
  expect(werewolf.view!(state, wolf).roles.filter((x) => x === '狼人')).toHaveLength(3)
  for (let p = 0; p < 10; p++) {
    const role = state.roles[p]
    const a = { type: 'night', at: role === '预言家' ? wolf : role === '村民' ? -2 : seer }
    expect(werewolf.validate(state, p, a, ctx)).toBeNull()
    state = werewolf.reduce(state, p, a, ctx).state
    if (p < 9) expect(werewolf.view!(state, null).votes[p]).toBe(-3)
  }
  expect(state.phase).toBe('talk')
  expect(state.alive.every(Boolean)).toBe(true)
  expect(werewolf.view!(state, seer).seen[seer]![wolf]).toBe(1)
  expect(werewolf.view!(state, wolf).seen[seer]).toEqual([])
  expect(targets({ ...state, phase: 'night' }, guard)).not.toContain(seer)
})
describe('掼蛋', () => {
  it('发完两副且每一张都能唯一辨认，不可重复选牌、开局过牌或窥视其他手牌', () => {
    const { state } = start(guandan, 4)
    expect(new Set(state.hands.flat()).size).toBe(108)
    expect(
      guandan.view!(state, null)
        .hands.flat()
        .every((x) => x === -1),
    ).toBe(true)
    const c = state.hands[0]![0]!
    expect(guandan.validate(state, 0, { type: 'play', at: 0, cards: [c, c] }, ctx)).toBeTruthy()
    expect(guandan.validate(state, 0, { type: 'pass', at: 0 }, ctx)).toBeTruthy()
    expect(guandan.validate(state, 0, { type: 'play', at: 0, cards: [state.hands[1]![0]!] }, ctx)).toBeTruthy()
  })
  it('各座的出牌公开可见，过牌不抹掉对家的牌，重新领出时清桌', () => {
    let { state } = start(guandan, 4)
    const cards = state.hands[0]!.slice(-1)
    state = guandan.reduce(state, 0, { type: 'play', at: 0, cards }, ctx).state
    for (const p of [1, 2, 3]) {
      state = guandan.reduce(state, p, { type: 'pass', at: 0 }, ctx).state
      if (p < 3) {
        const publicState = guandan.view!(state, null)
        expect(publicState.played[0]).toEqual(cards)
        expect(publicState.played[p]).toEqual([])
        expect(publicState.hands[0]!.every((c) => c === -1)).toBe(true)
      }
    }
    expect(state.turn).toBe(0)
    expect(state.played).toEqual([null, null, null, null])
  })
  it('配牌、A 的两端、炸弹顺序和四王', () => {
    const combo = (xs: number[]) => identify(xs, 0, null)!
    expect(combo([13, 3, 16]).kind).toBe('三张')
    expect(combo([13, 53])).toBeNull()
    expect(combo([12, 0, 1, 2, 16]).kind).toBe('顺子')
    expect(combo([11, 12, 0, 1, 2])).toBeNull()
    const flush = combo([8, 9, 10, 11, 12])
    const five = [1, 14, 27, 40, 55]
    expect(beats(flush, combo(five))).toBe(true)
    expect(beats(combo([...five, 68]), flush)).toBe(true)
    expect(combo([52, 53, 106, 107]).kind).toBe('四王炸')
  })
  it('升级赛经历换局、进还贡，打过 A 后由一队获胜', () => {
    let returned = 0
    const [end] = playToEnd(guandan, 4, {
      seeds: 1,
      maxSteps: 5000,
      options: { match: true },
      check: (_, a) => {
        if (a.type === 'return') returned++
      },
    })
    expect(returned).toBeGreaterThan(0)
    expect(end!.level).toBe(12)
    expect(end!.end!.winners).toHaveLength(2)
  }, 20000)
})
