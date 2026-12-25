/**
 * 按住录音：最长 5 秒。各家手机录出来的格式不一样，统一转成 16kHz 单声道 WAV 再上传，谁都能放。
 * 录音只在按住期间占用麦克风，松手立刻放开。
 */
import { onBeforeUnmount, ref } from 'vue'
import { setVoiceAudioMode } from '../design-system/audioSession'
import { audioContext } from '../design-system/sound'
import { lendMic } from '../games/core/micLoan'

export const MAX_RECORD_MS = 5000
const RATE = 16_000

/** 采样封成 WAV */
export function toWav(samples: Float32Array): Blob {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2))
  const text = (at: number, value: string) => { for (let i = 0; i < value.length; i++) view.setUint8(at + i, value.charCodeAt(i)) }
  text(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true)
  text(36, 'data'); view.setUint32(40, samples.length * 2, true)
  // 录得太小声时整体抬一抬，别让长辈听不清
  let peak = 0
  for (const v of samples) peak = Math.max(peak, Math.abs(v))
  const gain = peak > 0.02 ? Math.min(4, 0.9 / peak) : 1
  samples.forEach((v, i) => view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, v * gain)) * 32767), true))
  return new Blob([view.buffer], { type: 'audio/wav' })
}

export function useRecorder() {
  const state = ref<'idle' | 'asking' | 'recording' | 'working'>('idle')
  const elapsed = ref(0)
  const clip = ref<{ blob: Blob; url: string; ms: number } | null>(null)
  let media: MediaRecorder | null = null
  let stream: MediaStream | null = null
  let timer: ReturnType<typeof setInterval> | undefined
  /** 权限弹窗还没点完就松手了：拿到麦克风后马上放开，不录 */
  let cancelled = false
  let gone = false
  /** 人还留在一桌牌局的语音里：录的时候那边先闭麦，录完恢复 */
  let giveBack: (() => void) | undefined

  const free = () => { clearInterval(timer); stream?.getTracks().forEach((t) => t.stop()); stream = null; media = null; setVoiceAudioMode('off'); giveBack?.(); giveBack = undefined }
  function drop() { if (clip.value) URL.revokeObjectURL(clip.value.url); clip.value = null }

  async function start() {
    if (state.value !== 'idle') return
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('这个浏览器不支持录音，换系统浏览器打开试试')
    drop()
    cancelled = false
    state.value = 'asking'
    audioContext() // 趁还在点按手势里唤醒，等下解码要用
    giveBack = lendMic.value?.()
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }) } catch (e) {
      state.value = 'idle'
      giveBack?.(); giveBack = undefined
      throw new Error((e as DOMException)?.name === 'NotAllowedError' ? '没有麦克风权限，在浏览器设置里打开后再试' : '没有找到麦克风')
    }
    if (cancelled || gone) { free(); state.value = 'idle'; return }
    setVoiceAudioMode('talk')
    const chunks: Blob[] = []
    const rec = (media = new MediaRecorder(stream))
    const from = performance.now()
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
    rec.onstop = () => { const type = rec.mimeType; free(); void finish(new Blob(chunks, { type })) }
    rec.start()
    state.value = 'recording'
    elapsed.value = 0
    timer = setInterval(() => { elapsed.value = Math.min(MAX_RECORD_MS, performance.now() - from); if (elapsed.value >= MAX_RECORD_MS) stop() }, 50)
  }
  function stop() {
    cancelled = true
    clearInterval(timer)
    if (media?.state === 'recording') { state.value = 'working'; media.stop() }
  }
  const failed = ref('')
  async function finish(raw: Blob) {
    failed.value = ''
    try {
      const decoded = await audioContext().decodeAudioData(await raw.arrayBuffer())
      const seconds = Math.min(decoded.duration, MAX_RECORD_MS / 1000)
      if (seconds < 0.35) { failed.value = '录得太短啦，按住多说两句'; return }
      const offline = new OfflineAudioContext(1, Math.floor(seconds * RATE), RATE), source = offline.createBufferSource()
      source.buffer = decoded
      source.connect(offline.destination)
      source.start()
      const blob = toWav((await offline.startRendering()).getChannelData(0))
      if (!gone) clip.value = { blob, url: URL.createObjectURL(blob), ms: Math.round(seconds * 1000) }
    } catch { failed.value = '录音没有处理成功，再录一次试试' } finally { state.value = 'idle' }
  }
  onBeforeUnmount(() => { gone = true; if (media?.state === 'recording') { media.onstop = null; media.stop() } free(); drop() })
  return { state, elapsed, clip, failed, start, stop, drop }
}
