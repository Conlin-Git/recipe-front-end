// @vitest-environment jsdom
/** 有人说话时压低音效、说完再抬回；带声像的音效走独立节点。 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const targets: number[] = []
let panners: Array<{ pan: { value: number }; connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }>
beforeEach(() => {
  vi.resetModules(); vi.useFakeTimers(); targets.length = 0; panners = []
  const param = () => ({ value: 0, setTargetAtTime: (v: number) => targets.push(v), setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} })
  const node = () => ({ gain: param(), frequency: param(), Q: param(), connect: (x: unknown) => x, start() {}, stop() {} })
  vi.stubGlobal('AudioContext', class {
    state = 'running'; currentTime = 0; destination = {}
    createGain = node; createOscillator = node; createBiquadFilter = node; createDynamicsCompressor = node
    createStereoPanner() { const p = { pan: { value: 0 }, connect: vi.fn(), disconnect: vi.fn() }; panners.push(p); return p }
  })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

it('多个来源同时说话只压低一次，全部说完 350 毫秒后才恢复；中途又有人开口就不恢复', async () => {
  const { audioContext, duck } = await import('../../src/design-system/sound')
  audioContext()
  duck('a', true); duck('b', true)
  expect(targets).toEqual([0.18])
  duck('a', false); vi.advanceTimersByTime(1000)
  expect(targets).toEqual([0.18])
  duck('b', false); vi.advanceTimersByTime(200); duck('a', true); vi.advanceTimersByTime(1000)
  expect(targets).toEqual([0.18, 0.18])
  duck('a', false); vi.advanceTimersByTime(400)
  expect(targets.at(-1)).toBe(0.5)
})
it('声像收在左右范围内，静音时不建节点', async () => {
  const { audioContext, playAt, soundOn } = await import('../../src/design-system/sound')
  audioContext()
  playAt(5, 'pop'); playAt(-0.5, 'pop')
  expect(panners.map((p) => p.pan.value)).toEqual([0.8, -0.4])
  soundOn.value = false
  playAt(0, 'pop')
  expect(panners).toHaveLength(2)
})
