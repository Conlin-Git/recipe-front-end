// @vitest-environment jsdom
/** iPhone 静音拨片下也要出声：音效、持续发声、语音三方的要求怎么合并，老系统的无声通道何时开关。全程用假件，不出声。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15', DESKTOP = 'Mozilla/5.0 (Windows NT 10.0) Chrome/140'
const nav = navigator as { audioSession?: { type: string } }
let playing = false, plays = 0
let sound: typeof import('../../src/design-system/sound'), session: typeof import('../../src/design-system/audioSession')
let ctx: { state: string; onstatechange: (() => void) | null; resume: ReturnType<typeof vi.fn> }

async function boot(agent: string, native: boolean) {
  vi.resetModules()
  vi.stubGlobal('navigator', Object.create(null, { userAgent: { value: agent }, audioSession: { value: undefined, writable: true } }))
  if (native) (navigator as typeof nav).audioSession = { type: 'auto' }
  session = await import('../../src/design-system/audioSession')
  sound = await import('../../src/design-system/sound')
}
const type = () => (navigator as typeof nav).audioSession!.type
const hide = (hidden: boolean) => { Object.defineProperty(document, 'hidden', { configurable: true, value: hidden }); document.dispatchEvent(new Event('visibilitychange')) }

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  playing = false; plays = 0
  const node = () => ({ connect: (n: unknown) => n, disconnect() {}, start() {}, stop() {}, gain: param(), frequency: param(), Q: param() })
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} })
  vi.stubGlobal('AudioContext', class {
    state = 'running'; currentTime = 0; sampleRate = 10; destination = {}; onstatechange = null; resume = vi.fn(async () => {})
    constructor() { ctx = this as never }
    createDynamicsCompressor = node; createGain = node; createOscillator = node; createBufferSource = node; createBiquadFilter = node
    createBuffer = () => ({ getChannelData: () => new Float32Array(10) })
  })
  Object.defineProperty(HTMLMediaElement.prototype, 'paused', { configurable: true, get: () => !playing })
  HTMLMediaElement.prototype.play = async () => { playing = true; plays++ }
  HTMLMediaElement.prototype.pause = () => { playing = false }
})
afterEach(() => { hide(false); vi.useRealTimers(); vi.unstubAllGlobals() })

describe('iOS 17 起的原生接口', () => {
  beforeEach(() => boot(IPHONE, true))
  it('触摸过页面后按媒体播放；关掉音效还原，再打开又恢复', async () => {
    expect(type()).toBe('auto')
    sound.audioContext()
    expect(type()).toBe('playback')
    sound.soundOn.value = false
    await vi.advanceTimersByTimeAsync(0)
    expect(type()).toBe('auto')
    sound.soundOn.value = true
    await vi.advanceTimersByTimeAsync(0)
    expect(type()).toBe('playback')
    expect(plays).toBe(0) // 有原生接口就不需要无声通道
  })
  it('退出语音后音效照样能响；开麦优先于一切', () => {
    sound.audioContext()
    session.setVoiceAudioMode('listen'); expect(type()).toBe('playback')
    session.setVoiceAudioMode('talk'); expect(type()).toBe('play-and-record')
    session.keepAudioAlive('ambience', true); expect(type()).toBe('play-and-record')
    session.setVoiceAudioMode('off'); expect(type()).toBe('playback')
  })
  it('音效关着时，白噪音播放期间仍按媒体播放，停下就放开', async () => {
    sound.audioContext()
    sound.soundOn.value = false
    await vi.advanceTimersByTimeAsync(0)
    session.keepAudioAlive('ambience', true); expect(type()).toBe('playback')
    session.keepAudioAlive('ambience', false); expect(type()).toBe('auto')
  })
  it('被来电打断后，切回前台和下一次触摸都会唤醒并重新声明', () => {
    sound.installSoundUnlock()
    sound.audioContext()
    ctx.state = 'interrupted'; (navigator as typeof nav).audioSession!.type = 'auto'
    hide(true); expect(ctx.resume).not.toHaveBeenCalled()
    hide(false); expect(ctx.resume).toHaveBeenCalledTimes(1); expect(type()).toBe('playback')
    window.dispatchEvent(new Event('pointerdown')); expect(ctx.resume.mock.calls.length).toBeGreaterThan(1)
    ctx.state = 'running'; (navigator as typeof nav).audioSession!.type = 'auto'
    ctx.onstatechange!(); expect(type()).toBe('playback')
  })
})

describe('没有原生接口的老系统', () => {
  it('触摸后打开无声通道，15 秒没有新声音就关掉，再响一声又打开', async () => {
    await boot(IPHONE, false)
    sound.audioContext()
    expect([playing, plays]).toEqual([true, 1])
    vi.advanceTimersByTime(14_000); sound.play('tap')
    vi.advanceTimersByTime(14_000); expect(playing).toBe(true)
    vi.advanceTimersByTime(1500); expect(playing).toBe(false)
    sound.play('tap'); expect([playing, plays]).toEqual([true, 2])
  })
  it('白噪音期间一直开着；切到后台立刻关，回来接着开；停止后不再常驻', async () => {
    await boot(IPHONE, false)
    sound.installSoundUnlock()
    sound.audioContext()
    session.keepAudioAlive('ambience', true)
    vi.advanceTimersByTime(60_000); expect(playing).toBe(true)
    hide(true); expect(playing).toBe(false)
    hide(false); expect(playing).toBe(true)
    session.keepAudioAlive('ambience', false)
    vi.advanceTimersByTime(16_000); expect(playing).toBe(false)
  })
  it('关掉音效后不开通道；电脑和安卓完全不受影响', async () => {
    localStorage.setItem('afu_sound', 'off')
    await boot(IPHONE, false)
    sound.audioContext(); sound.play('tap'); expect(plays).toBe(0)
    localStorage.clear()
    await boot(DESKTOP, false)
    sound.audioContext(); sound.play('tap'); session.keepAudioAlive('x', true); expect(plays).toBe(0)
  })
})
