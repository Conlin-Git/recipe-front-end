// @vitest-environment jsdom
/** 掌机推流的声音：启动那一刻打开语音，也不会把推给朋友的游戏声换成语音自己的空音轨。全是假件，不出声。 */
import { afterEach, expect, it, vi } from 'vitest'

class FakeContext {
  static all: FakeContext[] = []
  state = 'running'; speaker = { speaker: this }; track = { from: this }
  get destination(): unknown { return this.speaker }
  constructor() { FakeContext.all.push(this) }
  node() { return { gain: { value: 1, setTargetAtTime() {} }, connect: (to: unknown) => to, disconnect() {} } }
  createGain() { return this.node() } createDynamicsCompressor() { return { ...this.node(), connect: () => this.node() } }
  createMediaStreamDestination() { return { ...this.node(), stream: { getAudioTracks: () => [this.track] } } }
}
const core = vi.hoisted(() => ({ boot: () => {} }))
vi.mock('nostalgist', () => ({ Nostalgist: { launch: async () => { core.boot(); return {} } } }))
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); FakeContext.all = [] })

it.each(['先开麦', '后开麦'])('启动途中%s：推流用的仍是模拟器的声音', async (order) => {
  vi.resetModules(); vi.useFakeTimers()
  vi.stubGlobal('AudioContext', FakeContext)
  vi.stubGlobal('fetch', async () => ({ ok: true, headers: new Headers({ 'content-type': 'text/javascript' }) }))
  const { Emulator, BUILTIN } = await import('../../src/games/nes/emulator'), { audioContext } = await import('../../src/design-system/sound')
  let game: FakeContext
  // 语音的静音检测和降噪各建一个，只读麦克风、不碰扬声器；全站共用的那个也会在这时用到
  const talk = () => { new AudioContext(); audioContext(); new AudioContext() }
  core.boot = () => {
    if (order === '先开麦') talk()
    game = new AudioContext() as unknown as FakeContext
    void game.destination // 核心每次出声都会取一次出口
    if (order === '后开麦') talk()
  }
  const launching = Emulator.launch(document.createElement('canvas'), BUILTIN[0]!)
  await vi.advanceTimersByTimeAsync(700)
  const added: unknown[] = []
  ;(await launching).capture({ captureStream: () => ({ getVideoTracks: () => [], addTrack: (t: unknown) => added.push(t) }) } as unknown as HTMLCanvasElement)
  expect(added).toHaveLength(1)
  expect(added[0] === game!.track).toBe(true) // 必须是同一个对象，几条假音轨长得一样
  expect(window.AudioContext).toBe(FakeContext) // 启动完还原
})
