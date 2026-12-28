/** 「提示一步」说得清是哪一张、哪一根；别人视角的复盘照旧含糊。放映室房主断线时的操作，连回来补发。 */
import { describe, expect, it } from 'vitest'
import { rngFrom } from '../../src/games/core/rng'
import guandan from '../../src/games/guandan'
import lanterns from '../../src/games/lanterns'
import relay from '../../src/games/relay'
import valley from '../../src/games/valley'
import werewolf from '../../src/games/werewolf'
import { WatchSync } from '../../src/games/watch/sync'
import { seats } from './helpers'

const GAMES = { guandan: [guandan, 4], lanterns: [lanterns, 3], relay: [relay, 3], valley: [valley, 3], werewolf: [werewolf, 6] } as const
describe.each(Object.entries(GAMES))('%s 的提示', (_, [module, n]) => {
  it('每一步都指明目标，不印问号和内部编号；别人的视角不说细节', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { engine, explain } = module as any
    let s = engine.init(seats(n), 7, { ...engine.defaultOptions, spirits: true }, 0), steps = 0, pointed = 0
    const rng = rngFrom(9)
    while (!engine.result(s) && steps++ < 160) {
      const seat = engine.active(s)[0], view = engine.view(s, seat), a = engine.ai(view, seat, 'normal', rng)
      const said = explain(view, seat, a)
      expect(said.text).not.toMatch(/undefined|NaN|-1|「\?」|「」/)
      if (said.targets?.length) pointed++
      const other = (seat + 1) % n, blind = explain(engine.view(s, other), seat, a, other)
      if (module !== (valley as unknown)) { expect(blind.text).not.toMatch(/「|[♠♥♣♦]/); expect(blind.targets ?? []).toEqual([]) }
      s = engine.reduce(s, seat, a, { rand: steps * 7919, now: 0 }).state
    }
    expect(pointed).toBeGreaterThan(steps / 3)
  })
})

it('放映室：房主断线那几秒按的暂停，连回来补发给大家；不是房主的不发', () => {
  for (const isHost of [true, false]) {
    const on: Record<string, () => void> = {}, sent: Array<{ k: string }> = []
    const conn = { isHost, now: () => 1000, room: { you: 'a', info: { host: isHost ? 'a' : 'b' } }, on: (k: string, f: () => void) => { on[k] = f; return () => {} }, onRelay: () => () => {}, relay: (_: string, p: { k: string }) => { sent.push(p) } }
    const sync = new WatchSync(conn as never)
    sync.state = { ...sync.state, rev: 3 }
    sent.length = 0; on.welcome!()
    expect(sent.map((p) => p.k)).toEqual(isHost ? ['ask', 'state'] : ['ask'])
  }
})
