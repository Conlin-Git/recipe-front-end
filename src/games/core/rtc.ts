/**
 * 房间内的 WebRTC 推流：一方推音视频，其余人点对点观看，并可经数据通道回传按键。
 * 服务器只转发几 KB 信令；使用公共 STUN，不自建中继（小带宽服务器承受不起视频流量）。
 */
import type { RoomConnection } from './connection'

const ICE: RTCConfiguration = {
  iceServers: [{ urls: ['stun:stun.miwifi.com:3478', 'stun:stun.qq.com:3478'] }, { urls: 'stun:stun.l.google.com:19302' }],
}
type Signal = { kind: 'hello' } | { kind: 'live'; on: boolean } | { kind: 'offer' | 'answer'; sdp: string } | { kind: 'ice'; candidate: RTCIceCandidateInit }
export const rtcSupported = () => typeof RTCPeerConnection !== 'undefined'

export class StreamHost {
  private readonly peers = new Map<string, RTCPeerConnection>()
  private readonly offs: Array<() => void> = []
  private readonly conn: RoomConnection
  private readonly channel: string
  private readonly stream: MediaStream
  private readonly onInput: (from: string, data: ArrayBuffer) => void
  onPeers: (count: number) => void = () => {}

  constructor(conn: RoomConnection, channel: string, stream: MediaStream, onInput: (from: string, data: ArrayBuffer) => void = () => {}) {
    this.conn = conn
    this.channel = channel
    this.stream = stream
    this.onInput = onInput
    this.offs.push(conn.onRelay(channel, (data, from) => void this.handle(data as Signal, from)))
    this.announce(true)
  }
  private announce(on: boolean) { this.conn.relay(this.channel, { kind: 'live', on } satisfies Signal) }

  private async handle(signal: Signal, from: string) {
    if (signal.kind === 'hello') return this.offer(from)
    const pc = this.peers.get(from)
    if (!pc) return
    try {
      if (signal.kind === 'answer') await pc.setRemoteDescription({ type: 'answer', sdp: signal.sdp })
      if (signal.kind === 'ice') await pc.addIceCandidate(signal.candidate)
    } catch { /* 迟到的信令属于上一次协商，忽略 */ }
  }
  private async offer(peer: string) {
    this.peers.get(peer)?.close()
    const pc = new RTCPeerConnection(ICE)
    this.peers.set(peer, pc)
    // 按键走不可靠通道：丢一帧没关系，绝不能排队造成延迟
    const input = pc.createDataChannel('input', { ordered: false, maxRetransmits: 0 })
    input.binaryType = 'arraybuffer'
    input.onmessage = (e) => { if (e.data instanceof ArrayBuffer) this.onInput(peer, e.data) }
    for (const track of this.stream.getTracks()) {
      const sender = pc.addTrack(track, this.stream)
      if (track.kind === 'video') {
        const params = sender.getParameters()
        params.degradationPreference = 'maintain-framerate'
        // 高分屏的画布可能是两三倍尺寸，编码前统一降到 720 行左右
        const down = Math.max(1, (track.getSettings().height ?? 720) / 720)
        for (const e of params.encodings ?? []) { e.maxBitrate = 4_000_000; e.priority = 'high'; e.scaleResolutionDownBy = down }
        sender.setParameters(params).catch(() => {})
      }
    }
    pc.onicecandidate = (e) => { if (e.candidate) this.conn.relay(this.channel, { kind: 'ice', candidate: e.candidate.toJSON() } satisfies Signal, peer) }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') { pc.close(); if (this.peers.get(peer) === pc) this.peers.delete(peer) }
      this.onPeers([...this.peers.values()].filter((p) => p.connectionState === 'connected').length)
    }
    await pc.setLocalDescription(await pc.createOffer())
    this.conn.relay(this.channel, { kind: 'offer', sdp: pc.localDescription!.sdp } satisfies Signal, peer)
  }
  dispose() {
    this.announce(false)
    this.offs.forEach((off) => off())
    this.peers.forEach((pc) => pc.close())
    this.peers.clear()
    this.stream.getTracks().forEach((t) => t.stop())
  }
}

export type ViewerState = 'waiting' | 'connecting' | 'live' | 'failed'

export class StreamViewer {
  private pc: RTCPeerConnection | null = null
  private input: RTCDataChannel | null = null
  private readonly offs: Array<() => void> = []
  private readonly conn: RoomConnection
  private readonly channel: string
  private readonly onStream: (stream: MediaStream | null) => void
  private readonly onState: (state: ViewerState) => void
  private early: RTCIceCandidateInit[] = []
  private timer: ReturnType<typeof setTimeout> | undefined
  private tries = 0

  constructor(conn: RoomConnection, channel: string, onStream: (stream: MediaStream | null) => void, onState: (state: ViewerState) => void) {
    this.conn = conn
    this.channel = channel
    this.onStream = onStream
    this.onState = onState
    this.offs.push(conn.onRelay(channel, (data, from) => void this.handle(data as Signal, from)), // 信令断线重连不影响已经连上的点对点画面，不要重新协商
      conn.on('welcome', () => { if (this.pc?.connectionState !== 'connected') this.hello() }))
    this.onState('waiting')
    this.hello()
  }
  private hello() { this.conn.relay(this.channel, { kind: 'hello' } satisfies Signal) }
  retry() { this.tries = 0; this.reset(); this.onState('connecting'); this.call() }
  /** 请求画面并计时：对方已经离开时不会有回应，到点继续重试直至提示失败 */
  private call() { this.hello(); clearTimeout(this.timer); this.timer = setTimeout(() => this.recover(), 12_000) }
  private reset() { clearTimeout(this.timer); this.pc?.close(); this.pc = null; this.input = null; this.early = [] }

  private async handle(signal: Signal, from: string) {
    if (signal.kind === 'live') {
      if (signal.on) this.hello()
      else { this.reset(); this.onStream(null); this.onState('waiting') }
      return
    }
    if (signal.kind === 'offer') {
      this.reset()
      this.onState('connecting')
      const pc = (this.pc = new RTCPeerConnection(ICE))
      pc.ontrack = (e) => {
        // 尽量不缓冲：打游戏时延迟比画面平滑更重要
        const receiver = e.receiver as RTCRtpReceiver & { playoutDelayHint?: number; jitterBufferTarget?: number }
        receiver.playoutDelayHint = 0
        receiver.jitterBufferTarget = 0
        this.onStream(e.streams[0] ?? new MediaStream([e.track]))
      }
      pc.ondatachannel = (e) => { this.input = e.channel }
      pc.onicecandidate = (e) => { if (e.candidate) this.conn.relay(this.channel, { kind: 'ice', candidate: e.candidate.toJSON() } satisfies Signal, from) }
      pc.onconnectionstatechange = () => {
        if (this.pc !== pc) return
        if (pc.connectionState === 'connected') { this.tries = 0; clearTimeout(this.timer); this.onState('live') }
        if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') this.recover()
      }
      this.timer = setTimeout(() => this.recover(), 12_000)
      await pc.setRemoteDescription({ type: 'offer', sdp: signal.sdp })
      for (const c of this.early.splice(0)) await pc.addIceCandidate(c).catch(() => {})
      await pc.setLocalDescription(await pc.createAnswer())
      this.conn.relay(this.channel, { kind: 'answer', sdp: pc.localDescription!.sdp } satisfies Signal, from)
    } else if (signal.kind === 'ice') {
      if (this.pc?.remoteDescription) await this.pc.addIceCandidate(signal.candidate).catch(() => {})
      else this.early.push(signal.candidate)
    }
  }
  private recover() {
    clearTimeout(this.timer)
    if (++this.tries > 3) { this.onState('failed'); return }
    this.onState('connecting')
    this.timer = setTimeout(() => this.call(), 1200)
  }
  send(data: Uint8Array<ArrayBuffer>) { if (this.input?.readyState === 'open') this.input.send(data) }
  dispose() { this.offs.forEach((off) => off()); this.reset() }
}
