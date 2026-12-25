/**
 * 所有游戏共用的底线，新游戏、新房规自动跟着查，不用另外登记：
 * 1. 残缺或恶意的动作：validate 只返回中文原因，绝不抛异常；放行了的，reduce 也走得下去，局面里不出现坏数字。
 * 2. 房规开关随便怎么组合、几个人玩、哪档 AI，都能打到底，得分构成加起来等于总分，解说不出错。
 */
import { describe, expect, it } from 'vitest'
import { GAMES } from '../../src/games/catalog'
import { isCustom, type GameModule, type RoomModule } from '../../src/games/core/registry'
import { pick, randInt, rngFrom } from '../../src/games/core/rng'
import type { Difficulty } from '../../src/games/core/types'
import { seats } from './helpers'

/* eslint-disable @typescript-eslint/no-explicit-any */
const loaders = import.meta.glob<{ default: RoomModule }>('../../src/games/*/index.ts')
const loaded = await Promise.all(GAMES.map(async (meta) => ({ meta, module: (await loaders[`../../src/games/${meta.id}/index.ts`]!()).default })))
const games = loaded.filter((g): g is { meta: (typeof GAMES)[number]; module: GameModule } => !isCustom(g.module))

const BAD: unknown[] = [null, -1, 0.5, NaN, Infinity, 1e9, '', 'x', '0', true, [], {}, [null], [0, 0], { length: 3 }, '__proto__', 'constructor', ['toString'], [[]], 'a'.repeat(5000), Array(3000).fill(0)]
/** 把一个好动作逐个字段改坏 */
function* spoil(value: any): Generator<any> {
  yield* BAD
  if (Array.isArray(value)) {
    yield [...value, ...value]
    yield value.slice(1)
    for (let i = 0; i < Math.min(value.length, 4); i++) for (const v of spoil(value[i])) yield value.map((old, j) => (j === i ? v : old))
  } else if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      const { [key]: _, ...rest } = value
      yield rest
      for (const v of spoil(value[key])) yield { ...value, [key]: v }
    }
  }
}
const broken = (v: any): boolean => (typeof v === 'number' ? !Number.isFinite(v) : v === undefined || (!!v && typeof v === 'object' && Object.values(v).some(broken)))
const viewOf = (engine: any, state: any, seat: number) => JSON.parse(JSON.stringify(engine.view ? engine.view(state, seat) : state))

describe('残缺和恶意的动作', () => {
  it.each(games.map((g) => [g.meta.name, g] as const))('%s', (_name, { meta, module: { engine } }) => {
    for (const n of new Set([meta.players[0], meta.players[1]])) {
      const rng = rngFrom(n * 97 + 5), seen = new Map<string, number>()
      let state: any = engine.init(seats(n), 11 + n, { ...engine.defaultOptions }, 0)
      for (let step = 0; step < 900 && !engine.result(state); step++) {
        const active = engine.active(state)
        if (!active.length) break
        const seat = pick(rng, active), ctx = { rand: Math.floor(rng() * 2 ** 32), now: step * 1000 }
        const action: any = engine.ai(viewOf(engine, state, seat), seat, 'easy', rng)
        const kind = `${action?.type}/${state.phase ?? ''}`
        if ((seen.get(kind) ?? 0) < 1) {
          seen.set(kind, 1)
          for (const bad of spoil(action)) for (const who of [seat, (seat + 1) % n]) {
            const why = engine.validate(state, who, bad, ctx)
            if (why !== null) expect(why).toMatch(/[一-龥]/)
            else expect(broken(engine.reduce(state, who, bad, ctx).state), `${kind} 放行了 ${JSON.stringify(bad)?.slice(0, 120)}`).toBe(false)
          }
        }
        // 打字竞速没到点不能交卷，其余游戏 AI 给的都必须合法
        if (engine.validate(state, seat, action, ctx)) break
        state = engine.reduce(state, seat, action, ctx).state
      }
    }
  })
})

/** 有 AI 对手、能单机打到底的 */
const playable = games.filter((g) => g.meta.solo && !g.module.realtime && !(g.module.soloSeats?.length === 1 && g.module.soloSeats[0] === 1))
const ROUNDS = 10
describe('房规随机组合，打到底', () => {
  it.each(playable.map((g) => [g.meta.name, g] as const))('%s', (_name, { meta, module }) => {
    const { engine } = module
    for (let round = 0; round < ROUNDS; round++) {
      const rng = rngFrom(round * 7919 + meta.id.length), n = meta.players[0] + randInt(rng, meta.players[1] - meta.players[0] + 1)
      const options: Record<string, unknown> = { ...engine.defaultOptions }
      for (const f of module.options ?? []) options[f.key] = f.type === 'switch' ? rng() < 0.5 : pick(rng, f.choices!).value
      const level = pick<Difficulty>(rng, ['easy', 'easy', 'normal']), label = `第 ${round} 组：${n} 人 ${level} ${JSON.stringify(options)}`
      let state: any = engine.init(seats(n), round + 1, options, 0), now = 0
      for (let step = 0; !engine.result(state); step++) {
        expect(step, `${label} 走了太多步`).toBeLessThan(8000)
        const active = engine.active(state)
        expect(active.length, `${label} 第 ${step} 步没有人能走`).toBeGreaterThan(0)
        const seat = pick(rng, active), action: any = engine.ai(viewOf(engine, state, seat), seat, level, rng), ctx = { rand: Math.floor(rng() * 2 ** 32), now: (now += 1000) }
        const why = engine.validate(state, seat, action, ctx)
        if (why) throw new Error(`${label} 第 ${step} 步，座位 ${seat} 的 AI 动作不合法：${why} ${JSON.stringify(action)}`)
        if (step % 5 === 0) expect(module.explain?.(state, seat, action).text ?? '', label).not.toMatch(/undefined|NaN|\[object/)
        state = engine.reduce(state, seat, action, ctx).state
      }
      expect(engine.active(state), label).toEqual([])
      const { scores } = engine.result(state)!, rows = module.summarize?.(state).breakdown?.filter((r) => !r.plain)
      if (scores && rows?.length) expect(scores.map((_, i) => rows.reduce((sum, r) => sum + r.values[i]!, 0)), `${label} 得分构成对不上总分`).toEqual(scores)
    }
  })
})
