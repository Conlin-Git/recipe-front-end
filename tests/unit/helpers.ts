/** 引擎通用测试工具：让 AI 自对弈到结束，并逐步检查引擎契约。 */
import { expect } from 'vitest'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, GameEngine, SeatInfo } from '../../src/games/core/types'

/* eslint-disable @typescript-eslint/no-explicit-any */
export const seats = (n: number): SeatInfo[] => Array.from({ length: n }, (_, seat) => ({ seat, name: `P${seat}`, kind: 'human' }))

export function start<S, A, O extends object>(engine: GameEngine<S, A, O>, players: number, options: Partial<O> = {}, seed = 1) {
  return { state: engine.init(seats(players), seed, { ...engine.defaultOptions, ...options }, 0) }
}

function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(freeze) }
  return value
}

interface PlayOptions<S, A> { seeds?: number; seedFrom?: number; difficulty?: Difficulty; maxSteps?: number; options?: object; check?: (state: S, action: A) => void }

/**
 * 每一步都检查：
 * - active 非空、AI 基于脱敏视图给出的动作合法；
 * - reduce 不修改入参（入参被深度冻结，修改会直接抛错）；
 * - 同样输入得到同样输出（确定性）；
 * - 状态可以无损 JSON 往返；
 * 结束时必须有 result 且 active 为空。返回每局的最终状态。
 */
export function playToEnd<S, A, O extends object>(engine: GameEngine<S, A, O>, players: number, { seeds = 3, seedFrom = 1, difficulty = 'normal', maxSteps = 3000, options = {}, check }: PlayOptions<S, A> = {}): S[] {
  const finals: S[] = []
  for (let seed = seedFrom; seed < seedFrom + seeds; seed++) {
    const rng = rngFrom(seed * 7919)
    let state = freeze(engine.init(seats(players), seed, { ...engine.defaultOptions, ...options } as O, 0))
    let steps = 0
    while (!engine.result(state)) {
      expect(++steps, `种子 ${seed} 超过 ${maxSteps} 步仍未结束`).toBeLessThanOrEqual(maxSteps)
      const active = engine.active(state)
      expect(active.length, `种子 ${seed} 第 ${steps} 步没有可行动的座位`).toBeGreaterThan(0)
      const seat = active[Math.floor(rng() * active.length)]!
      const view = engine.view ? engine.view(state, seat) : state
      const action = freeze(engine.ai(JSON.parse(JSON.stringify(view)), seat, difficulty, rng))
      const ctx = { rand: Math.floor(rng() * 2 ** 32), now: steps * 1000 }
      const reason = engine.validate(state, seat, action, ctx)
      if (reason) throw new Error(`种子 ${seed} 第 ${steps} 步，座位 ${seat} 的 AI 动作非法：${reason}\n${JSON.stringify(action)}`)
      const next = engine.reduce(state, seat, action, ctx).state
      if (steps % 7 === 0) expect(engine.reduce(state, seat, action, ctx).state).toEqual(next)
      if (steps % 11 === 0) expect(JSON.parse(JSON.stringify(next))).toEqual(next)
      check?.(next, action)
      state = freeze(next)
    }
    expect(engine.active(state)).toEqual([])
    const result = engine.result(state)!
    for (const w of result.winners) expect(w).toBeLessThan(players)
    if (result.scores) expect(result.scores).toHaveLength(players)
    finals.push(state)
  }
  return finals
}
