import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { GameEvent } from '../../src/games/core/types'
import clips from '../../src/games/doudizhu/calls.json'
import { tableCalls } from '../../src/games/doudizhu/calls'
import { KIND_NAME, type Kind } from '../../src/games/doudizhu/combos'
import { engine } from '../../src/games/doudizhu/engine'
import { start } from './helpers'

const state = { options: engine.defaultOptions, moves: [] }
const ids = (e: GameEvent) => tableCalls(e, state, 0).map((line) => line.id)
const play = (kind: Kind, rank: number, left: number) => ids({ type: 'play', combo: { kind, rank }, left, seat: 1 })

describe('斗地主报牌', () => {
  it('实局叫抢和加倍，三家都提交后才报加倍，单人暗选不会触发', () => {
    let { state: s } = start(engine, 3, { rob: true, double: true })
    const bid = (value: number) => {
      const step = engine.reduce(s, s.turn, { type: 'bid', value }, { rand: 4, now: 10 })
      s = step.state
      return step.events.flatMap((event) => tableCalls(event, s, 2)).map((line) => line.id)
    }
    expect(bid(1)).toEqual(['call'])
    expect(bid(0)).toEqual(['decline'])
    expect(bid(1)).toEqual(['rob'])
    expect(bid(0)).toEqual(['decline'])
    expect(s.phase).toBe('double')
    for (const seat of [2, 1, 0]) {
      const step = engine.reduce(s, seat, { type: 'double', on: seat === 0 }, { rand: 7, now: 100 })
      s = step.state
      const spoken = step.events.flatMap((event) => tableCalls(event, s, 2))
      expect(spoken).toEqual(seat === 0 ? [{ id: 'hold', pan: 0 }, { id: 'double', pan: 1 }, { id: 'hold', pan: -1 }] : [])
    }
    expect(ids({ type: 'stakes', doubled: [false, true, null] })).toEqual([])
    expect(ids({ type: 'stakes', doubled: [true, true, true] })).toEqual(['double'])
    expect(ids({ type: 'stakes', doubled: [false, false, false] })).toEqual(['hold'])
  })

  it('叫分制与不出、剩牌、春天分别播报，出完不再报警', () => {
    for (const value of [0, 1, 2, 3]) expect(ids({ type: 'bid', value, rob: false })).toEqual([value ? 'bid' + value : 'skip'])
    expect(ids({ type: 'pass' })).toEqual(['pass'])
    expect(play('pairs', 7, 2)).toEqual(['pairs', 'left2'])
    expect(play('plane2', 9, 1)).toEqual(['plane2', 'left1'])
    expect(play('rocket', 17, 0)).toEqual(['rocket'])
    expect(ids({ type: 'spring', kind: 'spring' })).toEqual(['spring'])
    expect(ids({ type: 'spring', kind: 'anti' })).toEqual(['anti'])
    for (const type of ['lead', 'round', 'timeout', 'ready', 'deal']) expect(ids({ type })).toEqual([])
  })

  it('两种格式均存在，所有点数和牌型都能在清单里定位，片段无重叠', () => {
    for (const file of [clips.webm, clips.mp3]) expect(existsSync('public' + file)).toBe(true)
    const names = new Set<string>()
    for (const kind of Object.keys(KIND_NAME) as Kind[]) {
      const top = kind === 'single' ? 17 : kind === 'pair' ? 15 : 3
      for (let rank = 3; rank <= top; rank++) {
        const [id] = play(kind, rank, 4)
        expect(id).toBe(kind === 'single' || kind === 'pair' ? kind + rank : kind)
        names.add(id!)
      }
    }
    expect(names.size).toBe(40)
    for (const id of names) expect(clips.phrases).toHaveProperty(id)
    expect(Object.keys(clips.phrases)).toHaveLength(56)
    let end = -1
    for (const [a, b] of Object.values(clips.phrases) as [number, number][]) {
      expect(a - end).toBeGreaterThan(0.12)
      expect(b - a).toBeGreaterThan(0.22)
      expect(b - a).toBeLessThan(1.65)
      end = b
    }
  })
})
