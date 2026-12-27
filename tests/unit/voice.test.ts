// @vitest-environment jsdom
/** 房内语音：默认只听、权限跟着服务端走、按住说话、屏蔽与音量、断线重连、退出后真正关掉麦克风。LiveKit 与麦克风都用假件，不会出声。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import type { RoomConnection } from '../../src/games/core/connection'

const m = vi.hoisted(() => ({ token: vi.fn(), duck: vi.fn(), level: { value: 0 }, denoise: { fail: false, made: 0 } }))
vi.mock('../../src/api/rooms', () => ({ getVoiceToken: m.token }))
vi.mock('../../src/design-system/sound', () => ({
  duck: m.duck, play: vi.fn(), vibrate: vi.fn(),
  audioContext: () => ({
    createAnalyser: () => ({ fftSize: 0, getFloatTimeDomainData: (d: Float32Array) => d.fill(m.level.value) }),
    createMediaStreamSource: () => ({ connect() {}, disconnect() {} }),
  }),
}))
vi.mock('../../src/games/core/voice-denoise', () => ({ Denoiser: class { constructor() { m.denoise.made++; if (m.denoise.fail) throw new Error('no worklet') } } }))
vi.mock('@sapphi-red/web-noise-suppressor', () => ({ loadRnnoise: async () => new ArrayBuffer(8), RnnoiseWorkletNode: class { connect() {} disconnect() {} destroy() {} } }))
vi.mock('livekit-client', () => {
  const names = new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : k) })
  return { setLogLevel: () => {}, Room: FakeRoom, RoomEvent: names, TrackEvent: names, Track: { Kind: { Audio: 'audio' }, Source: { Microphone: 'microphone' } }, DisconnectReason: { DUPLICATE_IDENTITY: 2, SERVER_SHUTDOWN: 3, PARTICIPANT_REMOVED: 4 } }
})

class FakeTrack {
  isMuted = false; stopped = false; processor: unknown = undefined; mediaStreamTrack = {}
  on() { return this }
  async mute() { await 0; this.isMuted = true; return this }
  async unmute() { await 0; this.isMuted = false; return this }
  stop() { this.stopped = true; this.processor = undefined }
  getProcessor() { return this.processor }
  async setProcessor(p: unknown) { await 0; this.processor = p }
  async stopProcessor() { this.processor = undefined }
}
class FakePeer {
  audioTrackPublications = new Map([['t', { setSubscribed: vi.fn() }]]); isMicrophoneEnabled = false; connectionQuality = 'unknown'; setVolume = vi.fn()
  constructor(public identity: string, public name = `名字${identity}`) {}
  get pub() { return this.audioTrackPublications.get('t')! }
}
class FakeRoom {
  static all: FakeRoom[] = []
  /** 新房间连上时的样子 */
  static next = { allowed: true, peers: [] as string[], fail: null as Error | null }
  static mic: () => Promise<FakeTrack> = async () => new FakeTrack()
  static get last() { return FakeRoom.all.at(-1)! }
  handlers = new Map<string, Array<(...a: unknown[]) => void>>(); remoteParticipants = new Map<string, FakePeer>(); canPlaybackAudio = true
  connected = false; tracks: FakeTrack[] = []; published: Array<{ track: FakeTrack; options: Record<string, unknown> }> = []; startAudio = vi.fn(async () => {})
  localParticipant = {
    identity: 'me', isMicrophoneEnabled: false, permissions: { canPublish: false },
    createTracks: async () => { const t = await FakeRoom.mic(); this.tracks.push(t); return [t] },
    publishTrack: async (track: FakeTrack, options: Record<string, unknown>) => { if (!this.localParticipant.permissions.canPublish) throw new Error('insufficient permissions'); this.published.push({ track, options }) },
    unpublishTrack: vi.fn(async () => {}),
  }
  constructor(public options: unknown) { FakeRoom.all.push(this) }
  on(name: string, fn: (...a: never[]) => void) { this.handlers.set(name, [...(this.handlers.get(name) ?? []), fn as never]); return this }
  emit(name: string, ...args: unknown[]) { this.handlers.get(name)?.forEach((fn) => fn(...args)) }
  async connect(url: string, token: string) {
    await 0
    if (FakeRoom.next.fail) throw FakeRoom.next.fail
    this.connected = true; this.localParticipant.permissions = { canPublish: FakeRoom.next.allowed }
    expect([url, token]).toEqual(['wss://x/livekit', 'jwt'])
    for (const id of FakeRoom.next.peers) this.remoteParticipants.set(id, new FakePeer(id))
  }
  disconnect = vi.fn(async () => { this.connected = false })
  permit(canPublish: boolean) { this.localParticipant.permissions = { canPublish }; this.emit('ParticipantPermissionsChanged', undefined, this.localParticipant) }
  arrive(id: string) { const p = new FakePeer(id); this.remoteParticipants.set(id, p); this.emit('ParticipantConnected', p); return p }
}

const { ApiError } = await import('../../src/api/request')
const { VoiceRoom } = await import('../../src/games/core/voice')
type Voice = InstanceType<typeof VoiceRoom>
const settle = async () => { for (let i = 0; i < 30; i++) await Promise.resolve() }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** 假的房间连接：只留语音用得到的部分 */
function fakeConn() {
  const handlers = new Map<string, Array<(m: unknown) => void>>()
  const on = (t: string, fn: (m: never) => void) => { handlers.set(t, [...(handlers.get(t) ?? []), fn as never]); return () => handlers.set(t, (handlers.get(t) ?? []).filter((f) => f !== (fn as never))) }
  const conn = {
    code: 'ABCDEF', credential: 'room-token', room: { you: 'me', info: null as unknown }, isHost: false, mySeat: 0 as number | null, told: [] as Array<{ k: string; to?: string }>, sent: [] as unknown[],
    on, onRelay: (ch: string, fn: (d: unknown, from: string, name: string) => void) => on('relay', ((x: { data: unknown; from: string }) => { if (ch === 'voice') fn(x.data, x.from, `名字${x.from}`) }) as never),
    relay: (_: string, data: { k: string }, to?: string) => { conn.told.push({ k: data.k, ...(to ? { to } : {}) }); return true },
    send: (x: unknown) => { conn.sent.push(x); return true },
    emit: (t: string, x: unknown = {}) => handlers.get(t)?.forEach((fn) => fn(x)),
    hear: (k: string, from: string) => conn.emit('relay', { data: { k }, from }),
  }
  return conn
}
let conn: ReturnType<typeof fakeConn>, voice: Voice, error: ReturnType<typeof vi.fn<(m: string) => void>>
beforeEach(() => {
  vi.stubGlobal('RTCPeerConnection', class {}); vi.stubGlobal('MediaStream', class {})
  Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true })
  FakeRoom.all = []; FakeRoom.next = { allowed: true, peers: [], fail: null }; FakeRoom.mic = async () => new FakeTrack()
  m.token.mockReset().mockResolvedValue({ url: 'wss://x/livekit', token: 'jwt' }); m.duck.mockReset(); m.level.value = 0; m.denoise.fail = false; m.denoise.made = 0
  conn = fakeConn(); voice = new VoiceRoom(conn as unknown as RoomConnection); error = vi.fn(); voice.onError = error
})
afterEach(() => { voice.dispose(); vi.useRealTimers(); vi.unstubAllGlobals() })
const mic = () => FakeRoom.last.published.at(-1)?.track
async function speaking() { await voice.join(); voice.setMuted(false); await settle(); expect(mic()!.isMuted).toBe(false); return mic()! }

describe('加入与退出', () => {
  it('结算后独自留在旧桌，网页触发 pagehide 时退出语音，后台不能重新开麦', async () => {
    vi.useFakeTimers()
    const input = await speaking()
    conn.room.info = { status: 'finished', seats: [{ id: 'me', connected: true, kind: 'human' }], spectators: [] }
    const old = FakeRoom.last
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
    // 真实 LiveKit 会在 pagehide 时主动断开，然后上报 Disconnected。
    old.emit('Disconnected', 1)
    await vi.advanceTimersByTimeAsync(5000)
    expect(old.disconnect).toHaveBeenCalledTimes(1)
    expect(input.stopped).toBe(true)
    expect(m.token).toHaveBeenCalledTimes(1)
    expect(voice.state.phase).toBe('off')
    expect(FakeRoom.all).toHaveLength(1)
    expect(conn.told.filter((m) => m.k === 'leave')).toHaveLength(1)
  })
  it('页面离开时取消尚未完成的加入，迟到的授权不能让旧页占用语音', async () => {
    const joining = voice.join()
    window.dispatchEvent(new PageTransitionEvent('pagehide'))
    await joining
    expect(voice.state.phase).toBe('off')
    expect(FakeRoom.all).toHaveLength(0)
  })
  it('页面离开时取消旧房排队的重连，新房只听且能主动开麦', async () => {
    vi.useFakeTimers()
    await speaking()
    FakeRoom.last.emit('Disconnected', 3)
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
    const next = fakeConn()
    next.code = 'NEW222'
    const fresh = new VoiceRoom(next as unknown as RoomConnection)
    try {
      await fresh.join()
      await vi.advanceTimersByTimeAsync(5000)
      expect(m.token).toHaveBeenCalledTimes(2)
      expect(voice.state.phase).toBe('off')
      expect(fresh.state.phase).toBe('on')
      expect(fresh.live).toBe(false)
      fresh.setMuted(false); await settle()
      expect(fresh.live).toBe(true)
      expect(mic()?.isMuted).toBe(false)
    } finally { fresh.dispose() }
  })
  it('加入后只听：不碰麦克风，凭证用进房的那一份', async () => {
    FakeRoom.next.peers = ['a']
    await voice.join(); await settle()
    expect(m.token).toHaveBeenCalledWith('ABCDEF', 'room-token')
    expect({ ...voice.state }).toMatchObject({ phase: 'on', muted: true, allowed: true })
    expect(voice.live).toBe(false)
    expect(FakeRoom.last.tracks).toHaveLength(0)
    expect([...voice.peers.values()].map((p) => [p.name, p.linked])).toEqual([['名字a', true]])
    expect(conn.told).toEqual([{ k: 'here' }])
  })
  it('点一下才开麦；退出后麦克风真正关掉，音效恢复音量', async () => {
    const track = await speaking()
    expect(FakeRoom.last.published[0]!.options).toMatchObject({ source: 'microphone', dtx: true, red: true, audioPreset: { maxBitrate: 32_000 } })
    voice.leave()
    expect(track.stopped).toBe(true)
    expect(FakeRoom.last.disconnect).toHaveBeenCalled()
    expect({ ...voice.state }).toMatchObject({ phase: 'off', muted: true, speaking: false, allowed: false })
    expect(m.duck).toHaveBeenLastCalledWith('voice', false)
    expect(conn.told.at(-1)).toEqual({ k: 'leave' })
  })
  it('服务器没有开启语音：说明原因，不下载也不连接', async () => {
    m.token.mockRejectedValue(new ApiError(503, '这台服务器还没有开启语音'))
    await voice.join()
    expect(error).toHaveBeenCalledWith('这台服务器还没有开启语音')
    expect(voice.state.phase).toBe('off')
    expect(FakeRoom.all).toHaveLength(0)
  })
  it('连不上语音服务器：自动再试一次，仍不行就回到未加入', async () => {
    vi.useFakeTimers()
    FakeRoom.next.fail = new Error('timeout')
    voice.join(); await vi.advanceTimersByTimeAsync(3000)
    expect([voice.state.phase, error.mock.calls.length, m.token.mock.calls.length]).toEqual(['off', 1, 2])
    // 第一次用的凭证刚好作废，自动重新领一张就连上了，不打扰玩家
    voice.join(); await vi.advanceTimersByTimeAsync(100)
    expect(voice.state.phase).toBe('joining')
    FakeRoom.next.fail = null; await vi.advanceTimersByTimeAsync(3000)
    expect([voice.state.phase, error.mock.calls.length]).toEqual(['on', 1])
  })
  it('连接途中离开页面：不会留下连接', async () => {
    const joining = voice.join()
    voice.dispose()
    await joining; await settle()
    expect(voice.state.phase).toBe('off')
    expect(FakeRoom.all.every((r) => !r.connected)).toBe(true)
    expect(error).not.toHaveBeenCalled()
  })
  it.each(['kicked', 'replaced', 'fatal'])('房间不能待了（%s）：退出并关掉麦克风', async (event) => {
    const track = await speaking()
    conn.emit(event)
    expect([voice.state.phase, track.stopped]).toEqual(['off', true])
  })
  it('没加入也看得到谁在语音里，离线的人会去掉', async () => {
    conn.emit('welcome'); expect(conn.told).toEqual([{ k: 'ask' }])
    conn.hear('here', 'a'); conn.hear('here', 'b'); conn.hear('here', 'me')
    expect([...voice.peers.keys()]).toEqual(['a', 'b'])
    conn.hear('leave', 'a')
    conn.room.info = { seats: [], spectators: [] }; conn.emit('room')
    expect(voice.peers.size).toBe(0)
    expect(FakeRoom.all).toHaveLength(0)
  })
})

describe('权限', () => {
  it('观战只能听；放开后也不自动开麦，点了才开', async () => {
    FakeRoom.next.allowed = false
    await voice.join()
    voice.setMuted(false); voice.setPtt(true); voice.hold(true); await settle()
    expect([voice.live, FakeRoom.last.tracks.length]).toEqual([false, 0])
    voice.setPtt(false)
    FakeRoom.last.permit(true); await settle()
    expect([voice.state.allowed, voice.live, FakeRoom.last.tracks.length]).toEqual([true, false, 0])
    voice.setMuted(false); await settle()
    expect(mic()!.isMuted).toBe(false)
  })
  it('说话时被禁麦：麦克风立刻关掉，恢复后仍是闭麦', async () => {
    const track = await speaking()
    FakeRoom.last.permit(false)
    expect([track.stopped, voice.live, voice.state.phase]).toEqual([true, false, 'on'])
    voice.setMuted(false); await settle()
    expect(voice.live).toBe(false)
    FakeRoom.last.permit(true); await settle()
    expect([voice.state.allowed, voice.live]).toEqual([true, false])
    voice.setMuted(false); await settle()
    expect(mic()).not.toBe(track)
  })
  it('等授权时被禁麦：刚拿到的麦克风关掉，不报错', async () => {
    let give!: (t: FakeTrack) => void
    FakeRoom.mic = () => new Promise((r) => { give = r })
    await voice.join(); voice.setMuted(false); await settle()
    expect(voice.state.opening).toBe(true)
    FakeRoom.last.permit(false)
    const late = new FakeTrack(); give(late); await settle()
    expect([late.stopped, FakeRoom.last.published.length, voice.state.opening]).toEqual([true, 0, false])
    expect(error).not.toHaveBeenCalled()
  })
  it('房主的操作经房间消息发给服务端，状态以服务端下发的为准', () => {
    voice.silence('a', true); voice.setOpenFloor(true)
    expect(conn.sent).toEqual([{ t: 'voicemute', member: 'a', on: true }, { t: 'voiceopen', on: true }])
    expect([voice.silenced('a'), voice.openFloor]).toEqual([false, false])
    conn.room.info = { voice: { open: true, muted: ['a'] } }
    expect([voice.silenced('a'), voice.silenced(), voice.openFloor]).toEqual([true, false, true])
  })
})

describe('麦克风', () => {
  it('按住说话：提前备好麦克风，按下出声，松开立刻闭麦', async () => {
    await voice.join()
    voice.hold(true); expect(voice.state.holding).toBe(false) // 没开这个模式时按住无效
    voice.setPtt(true); await settle()
    expect([mic()!.isMuted, voice.live]).toEqual([true, false])
    voice.hold(true); await settle(); expect(mic()!.isMuted).toBe(false)
    voice.hold(false); await settle(); expect(mic()!.isMuted).toBe(true)
    expect(FakeRoom.last.tracks).toHaveLength(1)
  })
  it('飞快地反复开关，按最后一次为准，也不会误报麦克风断开', async () => {
    const track = await speaking(), room = FakeRoom.last
    const mute = track.mute.bind(track)
    track.mute = async () => { await mute(); room.emit('TrackMuted', {}, room.localParticipant); return track }
    for (const muted of [true, false, true, false]) voice.setMuted(muted)
    await settle(); expect(track.isMuted).toBe(false)
    for (const muted of [true, false, true]) voice.setMuted(muted)
    await settle(); expect(track.isMuted).toBe(true)
    expect(error).not.toHaveBeenCalled()
  })
  it('没有权限时说明原因，仍然留在语音里听', async () => {
    FakeRoom.mic = async () => { throw Object.assign(new Error(), { name: 'NotAllowedError' }) }
    await voice.join(); voice.setMuted(false); await settle()
    expect(error.mock.calls[0]![0]).toContain('没有麦克风权限')
    expect({ ...voice.state }).toMatchObject({ phase: 'on', muted: true, opening: false })
  })
  it('等授权时退出：刚拿到的麦克风也关掉', async () => {
    let give!: (t: FakeTrack) => void
    FakeRoom.mic = () => new Promise((r) => { give = r })
    await voice.join(); voice.setMuted(false); await settle()
    voice.dispose()
    const late = new FakeTrack(); give(late); await settle()
    expect(late.stopped).toBe(true)
  })
  it('麦克风被拔掉：提示并回到只听', async () => {
    const track = await speaking()
    FakeRoom.last.emit('TrackMuted', {}, FakeRoom.last.localParticipant)
    expect([error.mock.calls[0]?.[0], voice.live, track.stopped]).toEqual(['麦克风已断开', false, true])
  })
  it('降噪默认打开，加载失败改用原声，不影响说话', async () => {
    const track = await speaking(); await settle(); await wait(0)
    expect(track.processor).toBeTruthy()
    voice.setDenoise(false); await settle()
    expect(track.processor).toBeUndefined()
    m.denoise.fail = true
    voice.setDenoise(true); await settle(); await wait(0)
    expect([track.processor, track.isMuted, voice.state.denoise]).toEqual([undefined, false, false])
    expect(error.mock.calls[0]![0]).toContain('原声')
  })
  it('自己出声时亮起，安静一会儿后熄灭；闭麦时不亮', async () => {
    m.level.value = 0.2
    await speaking(); await wait(160)
    expect(voice.state.speaking).toBe(true)
    expect(m.duck).toHaveBeenLastCalledWith('voice', true)
    voice.setMuted(true); await wait(160)
    expect(voice.state.speaking).toBe(false)
    expect(m.duck).toHaveBeenLastCalledWith('voice', false)
  })
})

describe('其他人', () => {
  it('说话、信号、麦克风状态跟着服务器走，有人说话时压低音效', async () => {
    await voice.join()
    const a = FakeRoom.last.arrive('a'), peer = () => voice.peers.get('a')!
    a.isMicrophoneEnabled = true; FakeRoom.last.emit('TrackUnmuted', {}, a)
    FakeRoom.last.emit('ConnectionQualityChanged', 'poor', a)
    FakeRoom.last.emit('ConnectionQualityChanged', 'excellent', FakeRoom.last.localParticipant)
    FakeRoom.last.emit('ActiveSpeakersChanged', [a])
    expect([peer().mic, peer().quality, peer().speaking, voice.state.quality]).toEqual([true, 1, true, 3])
    expect(m.duck).toHaveBeenLastCalledWith('voice', true)
    FakeRoom.last.emit('ParticipantDisconnected', a)
    expect(voice.peers.size).toBe(0)
    expect(m.duck).toHaveBeenLastCalledWith('voice', false)
  })
  it('音量可以到 150%，屏蔽后不再接收；对方重进后仍然有效', async () => {
    await voice.join()
    const a = FakeRoom.last.arrive('a')
    voice.setVolume('a', 9); expect([a.setVolume.mock.lastCall![0], voice.peers.get('a')!.volume]).toEqual([1.5, 1.5])
    voice.setBlocked('a', true)
    expect(a.pub.setSubscribed).toHaveBeenLastCalledWith(false)
    FakeRoom.last.emit('ActiveSpeakersChanged', [a])
    expect(voice.peers.get('a')!.speaking).toBe(false)
    FakeRoom.last.emit('ParticipantDisconnected', a)
    const again = FakeRoom.last.arrive('a')
    expect([again.setVolume.mock.lastCall![0], again.pub.setSubscribed.mock.lastCall![0]]).toEqual([1.5, false])
    const pub = { setSubscribed: vi.fn() }
    FakeRoom.last.emit('TrackPublished', pub, again); expect(pub.setSubscribed).toHaveBeenCalledWith(false)
    voice.setBlocked('a', false); expect(again.pub.setSubscribed).toHaveBeenLastCalledWith(true)
  })
})

describe('断线', () => {
  it('房间消息断线重连：语音不重连，只补报一次', async () => {
    const track = await speaking()
    conn.told.length = 0
    conn.emit('welcome'); conn.hear('ask', 'a'); await settle()
    expect(FakeRoom.all).toHaveLength(1)
    expect([voice.state.phase, track.stopped]).toEqual(['on', false])
    expect(conn.told).toEqual([{ k: 'here' }, { k: 'here', to: 'a' }])
  })
  it('语音断开：重新领凭证连上，麦克风恢复原样', async () => {
    const old = await speaking()
    vi.useFakeTimers()
    FakeRoom.next.fail = new Error('down')
    FakeRoom.last.emit('Disconnected', 3)
    expect([voice.state.phase, voice.state.retrying, voice.live, old.stopped]).toEqual(['on', true, false, true])
    await vi.advanceTimersByTimeAsync(800)
    FakeRoom.next.fail = null
    await vi.advanceTimersByTimeAsync(3000); await settle()
    expect(m.token).toHaveBeenCalledTimes(3)
    expect(voice.state.retrying).toBe(false)
    expect([mic() !== old, mic()!.isMuted]).toEqual([true, false])
  })
  it('一直连不上，或已经不在房间里：停下并提示', async () => {
    await voice.join()
    vi.useFakeTimers()
    FakeRoom.next.fail = new Error('down')
    FakeRoom.last.emit('Disconnected', 3)
    await vi.advanceTimersByTimeAsync(40_000)
    expect([voice.state.phase, error.mock.calls.length, m.token.mock.calls.length]).toEqual(['off', 1, 5])
    FakeRoom.next.fail = null
    await voice.join()
    m.token.mockClear().mockRejectedValue(new ApiError(403, '你已被移出该房间'))
    FakeRoom.last.emit('Disconnected', 3)
    await vi.advanceTimersByTimeAsync(40_000)
    expect([voice.state.phase, m.token.mock.calls.length]).toEqual(['off', 1])
  })
  it('重连途中退出：不会又连回去', async () => {
    await voice.join()
    vi.useFakeTimers()
    FakeRoom.last.emit('Disconnected', 3)
    voice.leave()
    await vi.advanceTimersByTimeAsync(40_000)
    expect([FakeRoom.all.length, voice.state.phase, voice.state.retrying]).toEqual([1, 'off', false])
  })
  it('被移出或在别处打开：不再重连', async () => {
    for (const reason of [4, 2]) {
      const track = await speaking()
      FakeRoom.last.emit('Disconnected', reason)
      expect([voice.state.phase, track.stopped]).toEqual(['off', true])
    }
    expect(FakeRoom.all).toHaveLength(2)
  })
})

describe('按键', () => {
  it('按住空格说话；打字时不抢空格；松开、切走窗口都会停', async () => {
    const { default: VoiceControl } = await import('../../src/components/games/VoiceControl.vue')
    const host = document.body.appendChild(document.createElement('div')), app = createApp(VoiceControl, { voice })
    app.mount(host)
    const input = document.body.appendChild(document.createElement('input'))
    const press = (type: string) => { const e = new KeyboardEvent(type, { code: 'Space', cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented }
    await voice.join(); expect(press('keydown')).toBe(false) // 自由麦模式不占用空格
    voice.setPtt(true); await settle(); await nextTick()
    input.focus(); expect([press('keydown'), voice.live]).toEqual([false, false])
    input.blur(); expect([press('keydown'), voice.live]).toEqual([true, true])
    input.focus(); press('keyup'); expect(voice.live).toBe(false) // 按着时点进了输入框，松开照样停
    input.blur(); press('keydown'); window.dispatchEvent(new Event('blur')); expect(voice.live).toBe(false)
    // 被房主禁麦后说不了话，空格还给页面（放映室要用它暂停）
    FakeRoom.last.permit(false); await nextTick(); expect(press('keydown')).toBe(false)
    FakeRoom.last.permit(true); await nextTick()
    // 鼠标点麦克风不抢焦点，掌机的键盘才不会失灵；点击本身照常
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    host.querySelector('.mic')!.dispatchEvent(down); expect(down.defaultPrevented).toBe(true)
    press('keydown'); expect(voice.live).toBe(true); app.unmount(); expect(voice.live).toBe(false)
    host.remove(); input.remove()
  })
})

describe('降噪处理器', () => {
  const contexts: Array<{ options: AudioContextOptions; state: string; close: () => Promise<void> }> = []
  const stub = (opts: { runs?: boolean; worklet?: boolean } = {}) => {
    contexts.length = 0
    vi.stubGlobal('AudioContext', class {
      state = 'suspended'; onstatechange = null; out = { stop: vi.fn() }
      audioWorklet = { addModule: async () => { if (opts.worklet === false) throw new Error('blocked') } }
      constructor(public options: AudioContextOptions) { contexts.push(this as never) }
      async resume() { if (opts.runs !== false) this.state = 'running' }
      async close() { this.state = 'closed' }
      createMediaStreamDestination() { return { channelCount: 2, stream: { getAudioTracks: () => [this.out] } } }
      createMediaStreamSource() { return { connect() {}, disconnect() {} } }
    })
  }
  const load = async () => new (await vi.importActual<typeof import('../../src/games/core/voice-denoise')>('../../src/games/core/voice-denoise')).Denoiser()
  it('单独用 48kHz 处理；换麦克风时输出不变，销毁后释放', async () => {
    stub()
    const d = await load(), track = {} as MediaStreamTrack
    await d.init({ track })
    const out = d.processedTrack!
    expect([contexts.length, contexts[0]!.options.sampleRate, !!out]).toEqual([1, 48_000, true])
    await d.restart({ track: {} as MediaStreamTrack }); expect(d.processedTrack).toBe(out)
    await d.destroy()
    expect([out.stop, contexts[0]!.state, d.processedTrack]).toEqual([expect.toSatisfy((f: ReturnType<typeof vi.fn>) => f.mock.calls.length === 1), 'closed', undefined])
  })
  it.each([{ worklet: false }, { runs: false }])('起不来就抛错并清理，绝不输出一条静音（%o）', async (opts) => {
    stub(opts)
    const d = await load()
    await expect(d.init({ track: {} as MediaStreamTrack })).rejects.toThrow()
    expect([contexts[0]!.state, d.processedTrack]).toEqual(['closed', undefined])
  })
})
