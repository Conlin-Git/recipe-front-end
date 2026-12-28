/** 暂时离开时 AI 由谁请来都一样：小牌说得清，十分钟后照样问一声。 */
import { afterEach, expect, it, vi } from 'vitest'
import { shallowReactive } from 'vue'
import { Presence } from '../../src/games/core/presence'

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
/* eslint-disable @typescript-eslint/no-explicit-any */
async function leave(before: boolean, serverFirst: boolean) {
  vi.useFakeTimers()
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} }); vi.stubGlobal('matchMedia', () => ({ matches: true }))
  const on: any = {}, seats = [{ seat: 0, id: 'me', kind: 'human', connected: true, autopilot: before }, { seat: 1, id: 'you', kind: 'human', connected: true, autopilot: false }]
  const conn: any = { features: new Set(['away']), status: { phase: 'open' }, room: { you: 'me', info: { status: 'playing', seats, spectators: [] } }, mySeat: 0, on: (t: string, f: any) => { (on[t] ??= []).push(f); return () => {} }, send: () => true }
  const session: any = shallowReactive({ isMyTurn: false, result: null, replaceable: true }), p = new Presence(conn, session), gaveUp = vi.fn(), room = () => on.room.forEach((f: any) => f({}))
  p.onGiveUp = gaveUp
  room(); p.leave('phone' as never); room()
  session.isMyTurn = true
  await vi.advanceTimersByTimeAsync(serverFirst ? 59_990 : 60_001)
  seats[0]!.autopilot = true; room()
  const covered = p.state.covered
  await vi.advanceTimersByTimeAsync(11 * 60_000 + 1000)
  p.dispose()
  return [covered, gaveUp.mock.calls.length]
}
it.each([['浏览器先请', false], ['服务端先请', true]])('%s：都算接手了，久不回来照样离席', async (_, first) => { expect(await leave(false, first)).toEqual([true, 1]) })
it('离开前自己就开着托管：不算替他请的，不催也不离席', async () => { expect(await leave(true, true)).toEqual([false, 0]) })
