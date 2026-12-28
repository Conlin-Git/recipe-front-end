/** 单机的限时环节：定时器早到一点点，也要能自己走下去。 */
import { afterEach, expect, it, vi } from 'vitest'
import { LocalSession } from '../../src/games/core/session'

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })
it('到点动作因为早了一毫秒被挡下：再试就过，不会停在那里', async () => {
  vi.useFakeTimers({ now: 1000 })
  const at = 4000
  const engine = {
    defaultOptions: {}, init: () => ({ done: false }), active: (s: { done: boolean }) => (s.done ? [] : [0]), result: () => null, ai: () => ({}),
    deadline: (s: { done: boolean }) => (s.done ? null : { at, seat: 0, action: { type: 'due' } }),
    validate: (_s: unknown, _seat: number, _a: unknown, ctx: { now: number }) => (ctx.now < at ? '时间还没到' : null), reduce: () => ({ state: { done: true }, events: [] }),
  }
  const players = [{ seat: 0, id: 'a', name: '我', avatar: null, kind: 'human', difficulty: 'normal', connected: true, autopilot: false }]
  const session = new LocalSession('kittens', { engine } as never, players as never, {})
  const real = Date.now
  let early = true
  vi.spyOn(Date, 'now').mockImplementation(() => real() - (early ? 1 : 0))
  await vi.advanceTimersByTimeAsync(3000)
  expect(session.state.done).toBe(false)
  early = false
  await vi.advanceTimersByTimeAsync(100)
  expect(session.state.done).toBe(true)
  session.dispose()
})
