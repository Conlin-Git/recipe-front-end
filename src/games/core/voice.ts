/**
 * 房内语音：声音经自己服务器上的 LiveKit 转发，人再多每人也只上传一路。
 *
 * 进来默认只听，点一下才打开麦克风。能不能说话由服务端按座位和房主的设置决定，这里只跟着权限走。
 * LiveKit 的代码在第一次加入时才下载；没加入的人通过房间消息知道有谁在语音里。
 */
import { reactive, shallowReactive } from 'vue'
import type { DisconnectReason, LocalAudioTrack, Participant, RemoteParticipant, Room } from 'livekit-client'
import { ApiError } from '../../api/request'
import { getVoiceToken } from '../../api/rooms'
import { setVoiceAudioMode } from '../../design-system/audioSession'
import { audioContext, duck } from '../../design-system/sound'
import type { RoomConnection } from './connection'

type LiveKit = typeof import('livekit-client')
type Signal = { k: 'ask' | 'here' | 'leave' }
/** 信号格数：3 良好，0 已断；null 表示还不知道 */
export type VoiceQuality = 0 | 1 | 2 | 3 | null
export interface VoicePeer {
  id: string; name: string
  /** 0–1.5，超过 1 由 WebAudio 放大 */
  volume: number
  /** 我把这个人屏蔽了：不下载也不播放 */
  blocked: boolean
  speaking: boolean; linked: boolean; mic: boolean; quality: VoiceQuality
}

const CHANNEL = 'voice', BITRATE = 32_000, MAX_VOLUME = 1.5
const LOUD = 0.018, HOLD_MS = 420, METER_MS = 110
const JOIN_RETRY_MS = 2500
/** LiveKit 自己重连失败后，重新领凭证再连，各等多久 */
const RETRY_MS = [500, 2000, 5000, 10_000]
const BARS: Record<string, VoiceQuality> = { excellent: 3, good: 2, poor: 1, lost: 0 }
const CAPTURE = { echoCancellation: true, noiseSuppression: true, autoGainControl: true }

/** 自己的音量表：静下来后再等一小会儿才算停，避免字与字之间闪烁 */
class Meter {
  private readonly analyser: AnalyserNode
  private readonly source: MediaStreamAudioSourceNode
  private readonly data: Float32Array<ArrayBuffer>
  private last = 0
  constructor(track: MediaStreamTrack) {
    const ac = audioContext()
    this.analyser = ac.createAnalyser()
    this.analyser.fftSize = 512
    this.data = new Float32Array(this.analyser.fftSize)
    this.source = ac.createMediaStreamSource(new MediaStream([track]))
    this.source.connect(this.analyser)
  }
  speaking(now: number) {
    this.analyser.getFloatTimeDomainData(this.data)
    let sum = 0
    for (const v of this.data) sum += v * v
    if (Math.sqrt(sum / this.data.length) > LOUD) this.last = now
    return this.last > 0 && now - this.last < HOLD_MS
  }
  dispose() { this.source.disconnect() }
}

function explainMic(error: unknown) {
  const name = error instanceof Error ? error.name : ''
  if (!window.isSecureContext) return '需要用 https 打开才能使用麦克风'
  if (name === 'NotAllowedError' || name === 'SecurityError') return '没有麦克风权限，请在浏览器的网站设置里允许后再试'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return '没有找到可用的麦克风'
  if (name === 'NotReadableError') return '麦克风正被其他程序占用'
  return '麦克风没有打开，请重试'
}

export class VoiceRoom {
  readonly state = shallowReactive({
    phase: 'off' as 'off' | 'joining' | 'on',
    /** 断线后正在自动重连 */
    retrying: false,
    /** 服务端现在允许我说话 */
    allowed: false,
    muted: true,
    /** 正在等麦克风授权 */
    opening: false,
    /** 按住说话：平时静音，按住空格或按钮时才出声 */
    ptt: false,
    holding: false,
    denoise: true,
    speaking: false,
    quality: null as VoiceQuality,
  })
  /** 语音里的其他人；自己没加入时也能看到有谁在 */
  readonly peers = reactive(new Map<string, VoicePeer>())
  onError: (message: string) => void = () => {}

  private readonly conn: RoomConnection
  private readonly offs: Array<() => void> = []
  /** 对每个人设的音量和屏蔽，对方重新加入、自己重连后仍然有效 */
  private readonly wishes = new Map<string, { volume: number; blocked: boolean }>()
  private lk: LiveKit | null = null
  private room: Room | null = null
  private track: LocalAudioTrack | null = null
  private meter: Meter | null = null
  private ticker: ReturnType<typeof setInterval> | undefined
  /** 每次加入、退出都加一，等待中的旧流程据此作废 */
  private run = 0
  /** 麦克风开关、降噪开关各自排队执行，连点时按最后的状态落定 */
  private micWork: Promise<void> = Promise.resolve()
  private filterWork: Promise<void> = Promise.resolve()
  /** 正在由我们自己开关麦克风的次数，用来认出「不是我们关的」 */
  private flipping = 0
  private unblock: (() => void) | null = null
  private disposed = false

  constructor(conn: RoomConnection) {
    this.conn = conn
    const out = () => this.leave()
    this.offs.push(
      conn.onRelay(CHANNEL, (data, from, name) => this.hear(data as Signal, from, name)),
      // 房间消息断线重连不影响已经连上的语音，只补报一次在不在
      conn.on('welcome', () => this.tell(this.state.phase === 'on' ? 'here' : 'ask')),
      conn.on('room', () => this.prune()),
      conn.on('kicked', out), conn.on('replaced', out), conn.on('fatal', out), conn.on('closed', out),
    )
    window.addEventListener('pagehide', this.onPageHide)
    // 创建得比 welcome 晚：自己补问一次谁在语音里
    if (conn.room.info) this.tell('ask')
  }
  // pagehide 后网页可能继续运行。先取消加入和重连，避免 LiveKit 的断开回调又替旧房开麦。
  private readonly onPageHide = () => this.leave()

  // ---- 房主的设置，随房间消息下发 ----
  private get rules() { return this.conn.room.info?.voice }
  /** 服务器没开语音时不显示入口；已经在语音里的不受影响，断不断由 LiveKit 说了算 */
  get available() { return !!this.rules?.enabled || this.state.phase !== 'off' }
  get isHost() { return this.conn.isHost }
  get openFloor() { return !!this.rules?.open }
  /** 是否被房主禁麦；不传就是问自己 */
  silenced(id = this.conn.room.you) { return !!this.rules?.muted.includes(id) }
  /** 是被管理员禁言的，不是房主禁的麦 */
  gagged(id = this.conn.room.you) { return !!this.conn.room.info?.gagged?.includes(id) }
  get seated() { return this.conn.mySeat !== null }
  silence(id: string, on: boolean) { this.conn.send({ t: 'voicemute', member: id, on }) }
  setOpenFloor(on: boolean) { this.conn.send({ t: 'voiceopen', on }) }

  // ---- 加入与退出 ----
  async join() {
    if (this.state.phase !== 'off' || this.disposed) return
    if (typeof RTCPeerConnection === 'undefined') return this.onError('这个浏览器不支持语音')
    audioContext() // 趁还在点击里，先让浏览器允许出声
    const run = ++this.run
    this.state.phase = 'joining'
    for (let retried = false; ; retried = true) {
      try { return await this.connect(run) } catch (error) {
        if (run !== this.run) return
        // 换座、禁麦的那一两秒里，刚领的凭证会跟着作废：等一会儿重新领一张再试
        if (!retried && !(error instanceof ApiError)) { await new Promise((r) => setTimeout(r, JOIN_RETRY_MS)); if (run === this.run) continue; return }
        this.close()
        return this.onError(error instanceof ApiError ? error.message : '语音没有连上，请检查网络后重试')
      }
    }
  }
  leave() {
    if (this.state.phase === 'off') return
    const told = this.state.phase === 'on'
    this.close()
    if (told) this.tell('leave')
  }
  dispose() {
    this.disposed = true
    this.leave()
    this.offs.forEach((off) => off())
    window.removeEventListener('pagehide', this.onPageHide)
    this.peers.clear()
  }

  private async connect(run: number) {
    // connection 里的凭证是私有的：登录用户和游客各有来源，这里要的正是进房用的那一份
    const { url, token } = await getVoiceToken(this.conn.code, this.conn.credential)
    const lk = await import('livekit-client')
    if (run !== this.run) return
    lk.setLogLevel('warn')
    const room = new lk.Room({
      // 经 WebAudio 播放：iPhone 上元素音量不可调，放大到 100% 以上也只能靠它
      webAudioMix: { audioContext: audioContext() },
      audioCaptureDefaults: CAPTURE,
    })
    this.lk = lk
    this.room = room
    this.listen(room, lk)
    setVoiceAudioMode('listen')
    try { await room.connect(url, token) } catch (error) {
      if (this.room === room) this.room = null
      throw error
    }
    if (run !== this.run) return void room.disconnect()
    // 连上之后才关心断线：没连上时由调用方处理，不重复触发重连
    room.on(lk.RoomEvent.Disconnected, (reason) => { if (this.room === room) this.lost(lk, reason) })
    this.state.phase = 'on'
    this.state.retrying = false
    this.state.quality = null
    this.peers.clear()
    for (const p of room.remoteParticipants.values()) this.meet(p)
    this.permit(room)
    this.ticker ??= setInterval(() => this.measure(), METER_MS)
    this.tell('here')
  }
  private close() {
    this.run++
    const room = this.room
    this.dropMic()
    this.room = null
    void room?.disconnect()
    clearInterval(this.ticker)
    this.ticker = undefined
    this.unblock?.()
    setVoiceAudioMode('off')
    Object.assign(this.state, { phase: 'off', retrying: false, allowed: false, opening: false, speaking: false, quality: null })
    for (const p of this.peers.values()) p.linked = p.speaking = p.mic = false
    duck(CHANNEL, false)
  }

  private listen(room: Room, lk: LiveKit) {
    const { RoomEvent: E, Track } = lk
    /** 旧连接迟到的事件不理会 */
    const mine = <A extends unknown[]>(fn: (...args: A) => void) => (...args: A) => { if (this.room === room) fn(...args) }
    const refresh = mine((_: unknown, p: Participant) => { const peer = this.peers.get(p.identity); if (peer) peer.mic = p.isMicrophoneEnabled })
    room
      .on(E.ParticipantConnected, mine((p: RemoteParticipant) => this.meet(p)))
      .on(E.ParticipantDisconnected, mine((p: RemoteParticipant) => { this.peers.delete(p.identity); this.hush() }))
      .on(E.TrackSubscribed, (track) => { if (track.kind === Track.Kind.Audio) track.attach() })
      .on(E.TrackUnsubscribed, (track) => { track.detach().forEach((el) => el.remove()) })
      .on(E.TrackPublished, mine((pub, p) => { if (this.wishes.get(p.identity)?.blocked) pub.setSubscribed(false); refresh(pub, p) }))
      .on(E.TrackUnpublished, refresh)
      .on(E.TrackUnmuted, refresh)
      .on(E.TrackMuted, mine((pub, p) => {
        refresh(pub, p)
        // 不是我们关的：麦克风被拔掉，又没有别的可用
        if (p === room.localParticipant && this.live && !this.flipping) { this.dropMic(); this.onError('麦克风已断开') }
      }))
      .on(E.ActiveSpeakersChanged, mine((list: Participant[]) => {
        const loud = new Set(list.map((p) => p.identity))
        for (const p of this.peers.values()) p.speaking = loud.has(p.id) && !p.blocked
        if (!this.meter) this.state.speaking = this.live && loud.has(room.localParticipant.identity)
        this.hush()
      }))
      .on(E.ConnectionQualityChanged, mine((quality: string, p: Participant) => {
        const bars = BARS[quality] ?? null, peer = this.peers.get(p.identity)
        if (p === room.localParticipant) this.state.quality = bars; else if (peer) peer.quality = bars
      }))
      .on(E.ParticipantPermissionsChanged, mine((_, p) => { if (p === room.localParticipant) this.permit(room) }))
      .on(E.Reconnecting, mine(() => { this.state.retrying = true }))
      .on(E.Reconnected, mine(() => { this.state.retrying = false; this.permit(room) }))
      .on(E.AudioPlaybackStatusChanged, mine(() => this.unlock(room)))
  }
  /** 浏览器暂时不让出声：等下一次触摸再开 */
  private unlock(room: Room) {
    this.unblock?.()
    if (room.canPlaybackAudio) return
    const start = () => { this.unblock?.(); void room.startAudio().catch(() => {}) }
    window.addEventListener('pointerdown', start, { capture: true })
    this.unblock = () => { window.removeEventListener('pointerdown', start, { capture: true }); this.unblock = null }
  }
  /** LiveKit 自己已经重试过，仍然断了：重新领凭证再连，麦克风恢复成断开前的样子 */
  private lost(lk: LiveKit, reason?: DisconnectReason) {
    const { DisconnectReason: R } = lk, mic = this.track ? { muted: this.state.muted } : null
    if (reason === R.PARTICIPANT_REMOVED || reason === R.DUPLICATE_IDENTITY) {
      this.leave()
      return this.onError(reason === R.PARTICIPANT_REMOVED ? '你已被移出语音' : '已在另一个窗口打开语音')
    }
    this.dropMic()
    this.room = null
    this.state.retrying = true
    for (const p of this.peers.values()) p.linked = p.speaking = false
    duck(CHANNEL, false)
    void this.revive(this.run, mic)
  }
  private async revive(run: number, mic: { muted: boolean } | null) {
    for (const wait of RETRY_MS) {
      await new Promise((r) => setTimeout(r, wait * (0.7 + Math.random() * 0.6)))
      if (run !== this.run) return
      try {
        await this.connect(run)
        if (run === this.run && mic && this.state.allowed) { this.state.muted = mic.muted; this.apply(this.state.ptt) }
        return
      } catch (error) {
        if (run !== this.run) return
        // 已经不在房间、服务器关了语音：再试也一样
        if (error instanceof ApiError && [401, 403, 404, 503].includes(error.status)) break
      }
    }
    this.leave()
    this.onError('语音断开了，点一下可以重新加入')
  }

  // ---- 自己的麦克风 ----
  get live() { return this.state.phase === 'on' && this.state.allowed && (this.state.ptt ? this.state.holding : !this.state.muted) }
  setMuted(muted: boolean) { if (muted || this.state.allowed) { this.state.muted = muted; this.apply() } }
  /** 打开时先把麦克风准备好，按下去才不会吞掉第一个字 */
  setPtt(ptt: boolean) { this.state.ptt = ptt; this.state.holding = false; this.state.muted = true; this.apply(ptt) }
  /** 别处要用麦克风（录语音便条）：先闭上，返回的函数恢复原样。录音会改掉 iPhone 的音频会话，也在这里改回来 */
  lend(): () => void {
    const talking = this.state.phase === 'on' && !this.state.ptt && !this.state.muted
    if (talking) this.setMuted(true)
    return () => {
      if (this.state.phase !== 'on') return
      setVoiceAudioMode(this.track ? 'talk' : 'listen')
      if (talking) this.setMuted(false)
    }
  }
  hold(on: boolean) { if (this.state.holding !== on && (!on || (this.state.ptt && this.state.allowed))) { this.state.holding = on; this.apply() } }
  setDenoise(on: boolean) { this.state.denoise = on; this.filter(true) }

  /** 服务端给不给说话。收回时真正关掉麦克风；恢复后不自动打开，等本人再点 */
  private permit(room: Room) {
    const allowed = !!room.localParticipant.permissions?.canPublish
    if (!allowed) this.dropMic()
    this.state.allowed = allowed
  }
  private apply(prepare = false) {
    // 闭麦要立刻生效，不排在授权、发布这些慢动作后面
    if (!this.live && this.track && !this.track.isMuted) void this.flip(this.track, false).catch(() => {})
    this.micWork = this.micWork.then(() => this.settle(prepare))
  }
  private async flip(track: LocalAudioTrack, live: boolean) {
    this.flipping++
    try { await (live ? track.unmute() : track.mute()) } finally { this.flipping-- }
  }
  private async settle(prepare: boolean) {
    const room = this.room
    if (!room || !this.state.allowed) return
    try {
      if (!this.track && (this.live || prepare)) await this.openMic(room)
      const track = this.track
      while (track && track === this.track && this.live === track.isMuted) await this.flip(track, this.live)
    } catch (error) {
      if (room !== this.room) return
      const barred = !this.state.allowed
      this.dropMic()
      if (!barred) this.onError(explainMic(error))
    }
  }
  /** 先静音着发布，出不出声交给 settle */
  private async openMic(room: Room) {
    this.state.opening = true
    let track: LocalAudioTrack | undefined
    try {
      setVoiceAudioMode('talk')
      track = (await room.localParticipant.createTracks({ audio: CAPTURE }))[0] as LocalAudioTrack
      const gone = () => this.room !== room || !this.state.allowed
      if (gone()) return track.stop()
      await track.mute()
      await room.localParticipant.publishTrack(track, { source: this.lk!.Track.Source.Microphone, audioPreset: { maxBitrate: BITRATE }, dtx: true, red: true, stopMicTrackOnMute: false })
      if (gone()) return track.stop()
      const mine = (this.track = track)
      // 换成别的麦克风后音轨是新的，音量表要重接
      mine.on(this.lk!.TrackEvent.Restarted, () => { if (this.track === mine) this.watch(mine) })
      this.watch(mine)
      this.filter()
    } catch (error) { track?.stop(); throw error } finally { this.state.opening = false }
  }
  private dropMic() {
    const { track, room } = this
    this.track = null
    this.meter?.dispose()
    this.meter = null
    this.state.muted = true
    this.state.holding = this.state.speaking = false
    if (room && this.state.phase === 'on') setVoiceAudioMode('listen')
    if (!track) return
    void room?.localParticipant.unpublishTrack(track, true).catch(() => {})
    track.stop()
  }
  /** 让降噪跟上开关；用不了就用原声，只在本人刚拨开关时才提示 */
  private filter(asked = false) {
    this.filterWork = this.filterWork.then(async () => {
      const track = this.track
      if (!track || !!track.getProcessor() === this.state.denoise) return
      try {
        if (this.state.denoise) {
          const { Denoiser } = await import('./voice-denoise')
          if (track !== this.track || !this.state.denoise) return
          await track.setProcessor(new Denoiser())
        } else await track.stopProcessor()
      } catch (error) {
        if (track !== this.track) return
        console.warn('[voice] 降噪没有启用，改用原声', error)
        this.state.denoise = false
        if (asked) this.onError('这个浏览器用不了降噪，已改用原声')
      }
      if (track === this.track) this.watch(track)
    })
  }
  private watch(track: LocalAudioTrack) {
    this.meter?.dispose()
    // 个别浏览器不允许不同采样率的音轨接进来，那就改看服务器通报的说话人
    try { this.meter = new Meter(track.mediaStreamTrack) } catch { this.meter = null }
  }
  private measure() {
    if (this.meter) this.state.speaking = this.live && this.meter.speaking(performance.now())
    else if (!this.live) this.state.speaking = false
    this.hush()
  }
  /** 有人在说话就压低音效 */
  private hush() { duck(CHANNEL, this.state.speaking || [...this.peers.values()].some((p) => p.speaking)) }

  // ---- 其他人 ----
  private meet(p: RemoteParticipant) {
    const { volume, blocked } = this.wishes.get(p.identity) ?? { volume: 1, blocked: false }
    this.peers.set(p.identity, { id: p.identity, name: p.name || '朋友', volume, blocked, speaking: false, linked: true, mic: p.isMicrophoneEnabled, quality: BARS[p.connectionQuality] ?? null })
    p.setVolume(volume)
    if (blocked) p.audioTrackPublications.forEach((pub) => pub.setSubscribed(false))
  }
  private wish(id: string, change: Partial<{ volume: number; blocked: boolean }>) {
    const peer = this.peers.get(id), next = { ...(this.wishes.get(id) ?? { volume: 1, blocked: false }), ...change }
    this.wishes.set(id, next)
    if (peer) Object.assign(peer, next)
    return this.room?.remoteParticipants.get(id)
  }
  setVolume(id: string, volume: number) { const v = Math.min(MAX_VOLUME, Math.max(0, volume)); this.wish(id, { volume: v })?.setVolume(v) }
  setBlocked(id: string, blocked: boolean) {
    this.wish(id, { blocked })?.audioTrackPublications.forEach((pub) => pub.setSubscribed(!blocked))
    const peer = this.peers.get(id)
    if (peer && blocked) { peer.speaking = false; this.hush() }
  }

  // ---- 没加入时也能看到谁在语音里 ----
  private tell(k: Signal['k'], to?: string) { this.conn.relay(CHANNEL, { k } satisfies Signal, to) }
  private hear(signal: Signal, from: string, name: string) {
    if (from === this.conn.room.you) return
    if (this.state.phase === 'on') { if (signal?.k === 'ask') this.tell('here', from); return }
    if (signal?.k === 'here') this.peers.set(from, { id: from, name, ...(this.wishes.get(from) ?? { volume: 1, blocked: false }), speaking: false, linked: false, mic: false, quality: null })
    if (signal?.k === 'leave') this.peers.delete(from)
  }
  /** 关掉页面没来得及道别的人，跟着房间名单去掉；自己在语音里时以 LiveKit 为准 */
  private prune() {
    const info = this.conn.room.info
    if (!info || this.state.phase === 'on') return
    const online = new Set([...info.seats.filter((s) => s.kind === 'human' && s.connected).map((s) => s.id), ...info.spectators.map((s) => s.id)])
    for (const id of [...this.peers.keys()]) if (!online.has(id)) this.peers.delete(id)
  }
}
