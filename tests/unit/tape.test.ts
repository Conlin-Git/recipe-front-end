// @vitest-environment jsdom
/** 一局一曲：谱曲、排孔、八音盒发条和纸带组件。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import PaperTape from '../../src/components/games/PaperTape.vue'
import { compose, MOST, turning } from '../../src/games/core/compose'
import { loadGame, type GameModule } from '../../src/games/core/registry'
import { rngFrom } from '../../src/games/core/rng'
import type { ReplayData } from '../../src/games/core/session'
import type { PlayerInfo } from '../../src/games/core/types'
import type { Tape } from '../../src/utils/keepsakes'
import { MusicBox } from '../../src/utils/musicBox'
import { LONGEST, PITCHES, punch, SHORTEST } from '../../src/utils/tape'

/* eslint-disable @typescript-eslint/no-explicit-any */
const audio = vi.hoisted(() => ({ made: 0, starts: [] as number[], gains: [] as number[] }))
vi.mock('../../src/design-system/sound', async () => {
  const { ref } = await import('vue')
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime: (v: number) => { audio.gains.push(v) } })
  const ctx: any = {
    state: 'running', destination: {}, get currentTime() { return performance.now() / 1000 },
    createGain: () => ({ gain: param(), context: ctx, connect: (to: any) => to, disconnect() {} }),
    createOscillator: () => ({ frequency: param(), connect: (to: any) => to, start: (at: number) => { audio.starts.push(at) }, stop() {} }),
  }
  return { soundOn: ref(false), play: () => {}, vibrate: () => {}, audioContext: () => { audio.made++; return ctx } }
})
const { soundOn } = await import('../../src/design-system/sound')

const people = (n: number): PlayerInfo[] => Array.from({ length: n }, (_, seat) => ({ seat, id: `u:${seat}`, name: `P${seat}`, avatar: null, kind: 'human', difficulty: 'normal', connected: true, autopilot: false }))
/** 让 AI 走一局，日志格式和真实对局一样 */
function playOut(module: GameModule, n: number, limit = 400): ReplayData {
  const { engine } = module, players = people(n), rng = rngFrom(77), log: ReplayData['log'] = []
  let state = engine.init(players.map((p) => ({ seat: p.seat, name: p.name, kind: 'human' as const })), 5, engine.defaultOptions, 1000)
  while (!engine.result(state) && log.length < limit) {
    const seat = engine.active(state)[0]!, view = engine.view ? engine.view(state, seat) : state
    const entry = { seat, action: engine.ai(view, seat, 'easy', rng), rand: Math.floor(rng() * 2 ** 32), now: 1000 + (log.length + 1) * 2500 }
    state = engine.reduce(state, seat, entry.action, entry).state
    log.push(entry)
  }
  return { players, seed: 5, options: {}, startedAt: 1000, log }
}
const tapeOf = (times: number[], seats = 2): Tape => ({ id: 't', game: 'gomoku', at: 0, names: people(seats).map((p) => p.name), notes: times.map((ms, i) => [i % seats, ms, 0]) })

describe('排孔', () => {
  it('几步到几百步都在 10 到 25 秒之间，孔按先后排', () => {
    for (const n of [1, 4, 30, 120, MOST]) {
      const { holes, total } = punch(tapeOf(Array.from({ length: n }, (_, i) => i * 3000)))
      expect(total).toBeGreaterThanOrEqual(SHORTEST)
      expect(total).toBeLessThanOrEqual(LONGEST)
      expect(holes).toHaveLength(n)
      expect(holes.every((x, i) => x.at < total && (!i || x.at > holes[i - 1]!.at))).toBe(true)
    }
  })
  it('想得久离得远，但想了十分钟也不会空出一大段', () => {
    const at = punch(tapeOf([0, 500, 15_500, 16_000, 616_000, 616_500])).holes.map((x) => x.at), gap = at.slice(1).map((v, i) => v - at[i]!)
    expect(gap[1]).toBeGreaterThan(gap[0]! * 1.5)
    expect(gap[3]).toBeGreaterThan(gap[1]!)
    expect(gap[3]).toBeLessThan(gap[0]! * 3.01)
  })
  it('座位越往后音区越高，关键一步是三个孔，都落在纸带上', () => {
    const tape = tapeOf(Array.from({ length: 60 }, (_, i) => i * 1700), 10)
    tape.notes.forEach((x, i) => { if (i % 7 === 0) x[2] = 1 })
    const { holes } = punch(tape), mean = (seat: number) => { const rows = holes.filter((x) => x.seat === seat).map((x) => x.rows[0]!); return rows.reduce((a, b) => a + b, 0) / rows.length }
    expect(mean(9)).toBeGreaterThan(mean(0) + 4)
    expect(holes.every((x) => x.rows.length === (x.key ? 3 : 1) && new Set(x.rows).size === x.rows.length && x.rows.every((r) => r >= 0 && r < PITCHES.length))).toBe(true)
    expect(punch(tape)).toEqual(punch(tape))
  })
  it('空纸带不出错', () => expect(punch(tapeOf([]))).toEqual({ holes: [], total: 0 }))
})

describe('谱曲', () => {
  it('璀璨宝石：标出分数跳得最大的三步，时间从开局算起', async () => {
    const module = (await loadGame('splendor')) as GameModule, data = playOut(module, 3), tape = compose('s-1', 'splendor', module, data)
    expect(tape.notes).toHaveLength(data.log.length)
    expect(tape.notes[0]).toEqual([data.log[0]!.seat, 2500, tape.notes[0]![2]])
    expect(tape.notes.filter((n) => n[2])).toHaveLength(3)
    expect(tape).toMatchObject({ id: 's-1', game: 'splendor', names: ['P0', 'P1', 'P2'] })
  })
  it('五子棋没有分数、象棋的「分数」是红黑方：一步也不标', async () => {
    for (const kind of ['gomoku', 'xiangqi'] as const) {
      const module = (await loadGame(kind)) as GameModule
      expect(turning(module, playOut(module, 2, 40)).size).toBe(0)
    }
  })
  it('分数算不出来时照样有曲子', () => {
    const module = { engine: { defaultOptions: {}, init: () => { throw new Error('坏了') }, score: () => 1 } } as unknown as GameModule
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(compose('x', 'uno', module, { players: people(2), seed: 1, options: {}, startedAt: 0, log: [{ seat: 0, action: {}, rand: 0, now: 5 }] }).notes).toEqual([[0, 5, 0]])
  })
  it('上千步的局均匀抽稀，时钟倒退也不会排乱', () => {
    const module = { engine: { defaultOptions: {} } } as unknown as GameModule
    const log = Array.from({ length: 1500 }, (_, i) => ({ seat: i % 4, action: {}, rand: 0, now: i === 700 ? 0 : i * 100 }))
    const { notes } = compose('x', 'monopoly', module, { players: people(4), seed: 1, options: {}, startedAt: 0, log })
    expect(notes.length).toBeLessThanOrEqual(MOST + 3)
    expect(notes.length).toBeGreaterThan(MOST - 5)
    expect(notes.every((n, i) => !i || n[1] >= notes[i - 1]![1])).toBe(true)
  })
})

describe('八音盒', () => {
  beforeEach(() => { vi.useFakeTimers(); audio.made = 0; audio.starts = []; audio.gains = []; soundOn.value = false })
  afterEach(() => { vi.useRealTimers() })
  const run = () => { const { holes, total } = punch(tapeOf([0, 1000, 2000, 3000, 4000])), rung: number[] = [], end = vi.fn(); const box = new MusicBox(holes, total, (i) => rung.push(i), end); return { box, rung, end, total, holes } }
  it('声音关着：纸带照走，不建音频；放完没有定时器剩下', () => {
    const { box, rung, end, total } = run()
    box.start()
    expect(vi.getTimerCount()).toBe(1)
    vi.advanceTimersByTime(total * 1000 + 50)
    expect(rung).toEqual([0, 1, 2, 3, 4])
    expect(end).toHaveBeenCalledTimes(1)
    expect([audio.made, audio.starts.length, vi.getTimerCount()]).toEqual([0, 0, 0])
  })
  it('声音开着：每个孔在该响的时刻响', () => {
    soundOn.value = true
    const { box, holes, total } = run(), t0 = performance.now() / 1000
    box.start()
    vi.advanceTimersByTime(total * 1000 + 50)
    const heard = [...new Set(audio.starts.map((at) => Math.round((at - t0) * 100)))]
    expect(heard).toHaveLength(5)
    heard.forEach((at, i) => expect(Math.abs(at / 100 - holes[i]!.at)).toBeLessThan(0.03))
  })
  it('放到一半关声音立刻静下来，纸带不停；切到后台整个停下', async () => {
    soundOn.value = true
    const { box, rung, end } = run()
    box.start()
    vi.advanceTimersByTime(600)
    soundOn.value = false
    await nextTick()
    expect(audio.gains.at(-1)).toBe(0)
    const before = audio.starts.length
    vi.advanceTimersByTime(3000)
    expect(audio.starts.length).toBe(before)
    expect(rung.length).toBeGreaterThan(1)
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    hidden.mockRestore()
    expect(end).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('纸带组件', () => {
  it('只要一条 Tape 就能画出来，按钮能放能停，插槽能加按钮', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    const host = document.createElement('div'), tape = tapeOf(Array.from({ length: 12 }, (_, i) => i * 900))
    tape.notes[3]![2] = 1
    const app = createApp({ render: () => h(PaperTape, { tape }, () => h('button', { class: 'extra' }, '收进抽屉')) })
    app.mount(host)
    expect(host.querySelectorAll('.hole')).toHaveLength(12)
    expect(host.querySelectorAll('[data-i="3"] circle')).toHaveLength(3)
    expect(host.querySelector('.who')!.textContent).toContain('P1')
    expect(host.querySelector('.extra')).not.toBeNull()
    const button = host.querySelector<HTMLButtonElement>('.acts button')!
    button.click(); await nextTick()
    expect(button.textContent).toContain('停下')
    button.click(); await nextTick()
    expect(button.textContent).toContain('放一遍')
    app.unmount()
    vi.unstubAllGlobals()
  })
})
