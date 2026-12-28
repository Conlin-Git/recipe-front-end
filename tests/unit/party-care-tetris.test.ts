/** 方块对战：页面停住或刷新的那几秒里对手发来的攻击，回来后照真实到达的时刻记，裁判复算才对得上。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RoomConnection } from '../../src/games/core/connection'
import { drive } from '../../src/games/tetris/bot'
import { replayDuel } from '../../src/games/tetris/duelProof'
import { engine, reportOf, type State } from '../../src/games/tetris/engine'
import { Duel } from '../../src/games/tetris/versus'
import { seats } from './helpers'

const START = 1_800_000_000_000
type Data = { k: string }
/** 两台设备各有一份本机存档；页面停住时消息先攒着，醒来再派发 */
class Device {
  readonly store = new Map<string, string>()
  readonly mail: Data[] = []
  peer!: Device
  fn: ((data: unknown, from: string) => void) | null = null
  readonly id: string
  constructor(id: string) { this.id = id }
  readonly conn = {
    status: { phase: 'open' }, now: () => Date.now(),
    onRelay: (_: string, fn: Device['fn']) => { this.fn = fn; return () => { this.fn = null } },
    relay: (_: string, data: Data) => { this.peer.mail.push(JSON.parse(JSON.stringify(data))); return true },
  } as unknown as RoomConnection
  use() { vi.stubGlobal('localStorage', { getItem: (k: string) => this.store.get(k) ?? null, setItem: (k: string, v: string) => this.store.set(k, v), removeItem: (k: string) => this.store.delete(k) }) }
  read() { this.use(); while (this.mail.length) this.fn?.(this.mail.shift(), this.peer.id) }
}
beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

/** 打到分出胜负。2 号位在第 pause 毫秒停住 away 毫秒，醒来后积压的消息先于第一次推进派发 */
function match(seed: number, { pause = 0, away = 0, reload = false } = {}) {
  vi.setSystemTime(START)
  const [a, b] = [new Device('u:1'), new Device('u:2')]
  a.peer = b; b.peer = a
  let s = engine.init(seats(2), seed, { duelProofVersion: 1 }, START) as State
  const join = (d: Device, seat: number) => { d.use(); return new Duel({ conn: d.conn, seat, foe: d.peer.id, seed, startAt: s.startAt }) }
  const duels = [join(a, 0), join(b, 1)], moves = [drive(duels[0]!.game, 45), drive(duels[1]!.game, 90)]
  let missed = 0, early = 0
  for (let t = -4000; !s.over && t < 200_000; t += 20) {
    vi.advanceTimersByTime(20)
    const asleep = away > 0 && t >= pause && t < pause + away
    // 停住超过 1.5 秒以后才发来的攻击，才会和旧时刻差得太多
    if (asleep && t < pause + 1600) early = b.mail.filter((m) => m.k === 'a').length
    if (asleep) missed = b.mail.filter((m) => m.k === 'a').length - early
    if (away && t === pause + away) {
      if (reload) { duels[1]!.dispose(); duels[1] = join(b, 1); moves[1] = drive(duels[1]!.game, 90) }
      b.read()
    }
    for (const [i, d] of [a, b].entries()) {
      if (i && asleep) continue
      d.read()
      // 2 号位打一阵就不管了，让他顶死，好收场
      if (t > 0 && (!i || t < pause + away + 12_000)) moves[i]!(duels[i]!.elapsed())
      duels[i]!.tick()
      const action = duels[i]!.verdict(s), ctx = { rand: 1, now: Date.now() }
      if (action && !engine.validate(s, i, action, ctx)) s = engine.reduce(s, i, action, ctx).state
    }
  }
  return { s, duels, missed }
}

describe('方块对战的裁判复算', () => {
  for (const [name, how] of [
    ['一路打完', { pause: 20_000 }],
    ['切走 4 秒再回来', { pause: 20_000, away: 4000 }],
    ['刷新页面，4 秒后接着打', { pause: 20_000, away: 4000, reload: true }],
  ] as const) it(`${name}：照样分出胜负、计入战绩`, () => {
    let missed = 0
    for (const seed of [2, 4, 23, 40]) {
      const { s, duels, missed: n } = match(seed, how)
      missed += n
      expect(s.over, `种子 ${seed}`).toMatchObject({ winners: [0] })
      expect(s.over!.unranked, `种子 ${seed}`).toBeUndefined()
      // 交上去的成绩就是本机看到的，按记录重放一遍也一样
      const { game } = duels[1]!, trace = (duels[1] as unknown as { log: { save(): string } }).log.save()
      expect(reportOf(replayDuel(s, 1, game.time, trace)!.game)).toEqual(reportOf(game))
      expect(s.reports[1]).toEqual(reportOf(game))
    }
    // 确实有攻击是在他不在的时候发来的，否则这条什么也没测到
    if ('away' in how) expect(missed).toBeGreaterThan(0)
  })
})
