/**
 * 麦克风降噪（RNNoise）：滤掉键盘、风扇这类持续噪声，只留人声。
 * 处理脚本和 wasm 都从自己的服务器下载，打开麦克风后才加载；任何一步失败都抛错，由调用方改用原声。
 */
import { loadRnnoise, RnnoiseWorkletNode } from '@sapphi-red/web-noise-suppressor'
import wasmUrl from '@sapphi-red/web-noise-suppressor/rnnoise.wasm?url'
import simdUrl from '@sapphi-red/web-noise-suppressor/rnnoise_simd.wasm?url'
import workletUrl from '@sapphi-red/web-noise-suppressor/rnnoiseWorklet.js?url'
import type { AudioProcessorOptions, Track, TrackProcessor } from 'livekit-client'

export class Denoiser implements TrackProcessor<Track.Kind.Audio, AudioProcessorOptions> {
  readonly name = 'rnnoise'
  processedTrack?: MediaStreamTrack
  private ctx: AudioContext | null = null
  private node: RnnoiseWorkletNode | null = null
  private source: MediaStreamAudioSourceNode | null = null

  async init({ track }: { track: MediaStreamTrack }) {
    // RNNoise 只认 48kHz；全站共用的 AudioContext 跟着声卡走，可能是 44.1kHz，所以单独开一个
    const ctx = (this.ctx = new AudioContext({ sampleRate: 48_000, latencyHint: 'interactive' }))
    try {
      const [wasmBinary] = await Promise.all([loadRnnoise({ url: wasmUrl, simdUrl }), ctx.audioWorklet.addModule(workletUrl)])
      // 没跑起来的 AudioContext 只会输出静音，不如用原声。resume 可能一直不返回，所以限时
      await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 800))])
      if (ctx.state !== 'running') throw new Error(`AudioContext ${ctx.state}`)
      // 来电等打断结束后自动恢复，否则对方会一直听不到
      ctx.onstatechange = () => { if (ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume().catch(() => {}) }
      const out = ctx.createMediaStreamDestination()
      out.channelCount = 1
      this.node = new RnnoiseWorkletNode(ctx, { maxChannels: 1, wasmBinary })
      this.node.connect(out)
      this.feed(track)
      this.processedTrack = out.stream.getAudioTracks()[0]
    } catch (error) { await this.destroy(); throw error }
  }
  private feed(track: MediaStreamTrack) {
    this.source?.disconnect()
    this.source = this.ctx!.createMediaStreamSource(new MediaStream([track]))
    this.source.connect(this.node!)
  }
  /** 换了麦克风：只换输入，输出音轨不变 */
  async restart({ track }: { track: MediaStreamTrack }) { if (this.node) this.feed(track); else await this.init({ track }) }
  async destroy() {
    const ctx = this.ctx
    this.source?.disconnect()
    this.node?.destroy()
    this.node?.disconnect()
    this.processedTrack?.stop()
    this.ctx = this.node = this.source = null
    this.processedTrack = undefined
    if (ctx) { ctx.onstatechange = null; if (ctx.state !== 'closed') await ctx.close().catch(() => {}) }
  }
}
