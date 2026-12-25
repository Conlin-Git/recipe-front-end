/**
 * 复盘时选了某人的视角：别人走的那几步，解说只说他当时看得到的。
 * 局面这时已经按他的视角脱敏，动作还是原样，所以会漏的只有动作里的暗牌、暗选。
 */
import { describe, expect, it } from 'vitest'
import type { GameModule } from '../../src/games/core/registry'
import { rngFrom } from '../../src/games/core/rng'
import carcassonne from '../../src/games/carcassonne'
import davinci from '../../src/games/davinci'
import duel from '../../src/games/duel'
import forsale from '../../src/games/forsale'
import { nameOfHouse } from '../../src/games/forsale/data'
import { HOUSES } from '../../src/games/forsale/rules'
import lostcities from '../../src/games/lostcities'
import rummikub from '../../src/games/rummikub'
import splendor from '../../src/games/splendor'
import wingspan from '../../src/games/wingspan'
import { birdOf, BONUSES, FOODS } from '../../src/games/wingspan/data'
import { seats } from './helpers'

/* eslint-disable @typescript-eslint/no-explicit-any */
interface Step { before: any; seat: number; action: any }
const GAMES = { wingspan, carcassonne, davinci, duel, forsale, lostcities, rummikub, splendor } as unknown as Record<string, GameModule>
const PLAYERS: Record<string, number> = { duel: 2, lostcities: 2 }
const cache = new Map<string, Step[]>()
/** 让 AI 打几局，记下每一步走之前的完整局面 */
function steps(id: string): Step[] {
  if (cache.has(id)) return cache.get(id)!
  const { engine } = GAMES[id]!, list: Step[] = [], n = PLAYERS[id] ?? 3, games = id === 'davinci' ? 8 : 2
  for (let game = 1; game <= games; game++) {
    const rng = rngFrom(game * 991), options = { ...engine.defaultOptions, ...(id === 'davinci' ? { joker: true } : {}) }
    let state = engine.init(seats(n), game, options, 0)
    for (let i = 0; i < 700 && !engine.result(state); i++) {
      const active = engine.active(state), seat = active[Math.floor(rng() * active.length)]!
      const action = engine.ai(JSON.parse(JSON.stringify(engine.view!(state, seat))), seat, game % 2 ? 'normal' : 'easy', rng)
      list.push({ before: state, seat, action })
      state = engine.reduce(state, seat, action, { rand: Math.floor(rng() * 2 ** 32), now: i * 1000 }).state
    }
  }
  cache.set(id, list)
  return list
}
const others = (id: string, seat: number) => Array.from({ length: PLAYERS[id] ?? 3 }, (_, i) => i).filter((i) => i !== seat)
/** 换成别人的视角来听这一步 */
const heard = (id: string, { before, seat, action }: Step, viewer: number) => GAMES[id]!.explain!(JSON.parse(JSON.stringify(GAMES[id]!.engine.view!(before, viewer))), seat, action, viewer)
const told = (id: string, step: Step) => GAMES[id]!.explain!(step.before, step.seat, step.action)
const all = (e: { text: string; why?: string }) => `${e.text}\n${e.why ?? ''}`
const of = (id: string, test: (s: Step) => boolean) => { const list = steps(id).filter(test); expect(list.length).toBeGreaterThan(0); return list }

describe('换成别人的视角', () => {
  it.each(Object.keys(GAMES))('%s：每一步都说得出来，脱敏后的空值不会冒出来', (id) => {
    for (const step of steps(id)) for (const viewer of others(id, step.seat)) {
      const { text, why = '' } = heard(id, step, viewer)
      expect(text).toMatch(/[一-龥]/)
      expect(text + why, JSON.stringify(step.action)).not.toMatch(/undefined|null|NaN|\[object/)
    }
  })

  /** 本来就当着大家的面走的，照常说，一个字不少 */
  const OPEN: Record<string, string[]> = {
    wingspan: ['play', 'act', 'dice', 'food', 'eggs', 'card', 'spend', 'use', 'echo', 'pass', 'reroll'], carcassonne: ['place', 'meeple', 'skip'], davinci: ['draw', 'guess', 'place', 'stop'],
    duel: ['pick', 'first', 'sell', 'build', 'wonder', 'token', 'raze', 'revive'], forsale: ['bid', 'pass'], lostcities: ['play', 'draw', 'ready'], rummikub: ['play', 'draw', 'pass'], splendor: ['take', 'reserve', 'buy', 'discard', 'noble', 'pass'],
  }
  it.each(Object.keys(GAMES))('%s：公开的动作照常说', (id) => {
    for (const step of of(id, (s) => OPEN[id]!.includes(s.action.type))) expect(heard(id, step, others(id, step.seat)[0]!).text).toBe(told(id, step).text)
  })
})

describe('不说破', () => {
  const names = (cards: number[]) => cards.map((c) => birdOf(c).name)
  const clean = (text: string, words: string[]) => { for (const w of words) expect(text).not.toContain(w) }

  it('展翅翱翔：开局留了哪几张、几张、什么食物、哪张奖励卡', () => {
    for (const step of of('wingspan', (s) => s.action.type === 'keep')) {
      const said = all(heard('wingspan', step, others('wingspan', step.seat)[0]!))
      clean(said, [...names(step.action.birds), ...FOODS, ...BONUSES.map((b) => b.name)])
      expect(said).not.toMatch(/\d/)
      expect(told('wingspan', step).text).toContain(BONUSES[step.action.bonus - 1]!.name)  // 全明牌时照常说
    }
  })
  it('展翅翱翔：垫下去、弃掉的手牌只说几张', () => {
    for (const step of of('wingspan', (s) => s.action.type === 'cards')) {
      const said = heard('wingspan', step, others('wingspan', step.seat)[0]!)
      clean(all(said), names(step.action.cards))
      expect(said.text).toContain(`${step.action.cards.length} 张`)
      expect((said.targets ?? []).join()).not.toMatch(/data-hand/)
      expect(told('wingspan', step).text).toContain(names(step.action.cards)[0])
    }
  })
  it('展翅翱翔：后来又留下的奖励卡', () => {
    const { engine, explain } = GAMES.wingspan!, base = steps('wingspan').find((s) => s.before.phase !== 'open')!
    const before = JSON.parse(JSON.stringify(base.before))
    before.wait = { kind: 'bonus', seat: 0, at: null }; before.sides[0].offer = [3, 5]
    const said = explain!(engine.view!(before, 1), 0, { type: 'bonus', card: 5 }, 1)
    clean(all(said), BONUSES.flatMap((b) => [b.name, b.text]))
    expect(explain!(before, 0, { type: 'bonus', card: 5 }).text).toContain(BONUSES[4]!.name)
  })
  it('房产拍卖：暗选了哪一套房产', () => {
    for (const step of of('forsale', (s) => s.action.type === 'sell')) {
      const said = heard('forsale', step, others('forsale', step.seat)[0]!)
      clean(all(said), HOUSES.map(nameOfHouse))
      expect(all(said)).not.toMatch(/\d/)
      expect((said.targets ?? []).join()).not.toMatch(/data-card/)
      expect(told('forsale', step).text).toContain(nameOfHouse(step.action.house))
    }
  })
  it('达芬奇密码：有没有百搭、放在哪；猜牌的理由也不替他说手里的牌', () => {
    const ready = of('davinci', (s) => s.action.type === 'ready')
    expect(ready.some((s) => s.action.at.length)).toBe(true)
    for (const step of ready) expect(all(heard('davinci', step, others('davinci', step.seat)[0]!))).toBe('就绪\n')
    for (const step of of('davinci', (s) => ['guess', 'stop', 'place'].includes(s.action.type))) expect(heard('davinci', step, others('davinci', step.seat)[0]!).why).toBeUndefined()
  })
  it('璀璨宝石：暗中保留的不说是哪张；失落的城市、拉密从牌堆摸到什么也不说', () => {
    for (const step of of('splendor', (s) => s.action.type === 'reserve' && 'level' in s.action)) expect(heard('splendor', step, others('splendor', step.seat)[0]!).text).toMatch(/^暗中保留/)
    for (const step of of('lostcities', (s) => s.action.type === 'draw' && s.action.from === 'deck')) expect(heard('lostcities', step, others('lostcities', step.seat)[0]!).text).toBe('从牌堆摸一张')
    for (const step of of('rummikub', (s) => s.action.type === 'draw')) expect(heard('rummikub', step, others('rummikub', step.seat)[0]!).text).toBe('从牌池摸 1 张')
  })
})
