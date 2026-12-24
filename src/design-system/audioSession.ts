/**
 * 统一管理 iPhone 的音频会话。
 *
 * 音效、白噪音、节拍器和掌机都由 Web Audio 发声，iOS 默认把它当「伴随音」：侧边拨到静音就完全听不见，调大媒体音量也没用。
 * 要声明成「媒体播放」才出得来。iOS 17 起用 navigator.audioSession 声明；更早的系统和部分微信没有这个接口，
 * 改为同时放一段无声的 <audio>，系统就会按媒体播放处理。其他平台什么也不做。
 *
 * 语音和音效都从这里提要求，按「开麦 > 要出声 > 默认」取最高的一个，互不覆盖。
 */
type SessionType = 'auto' | 'playback' | 'play-and-record'
export type VoiceAudioMode = 'off' | 'listen' | 'talk'

/** 没有新声音后多久放掉无声通道：一直开着会让锁屏出现空白播放器，也费电 */
const IDLE_MS = 15_000

let voice: VoiceAudioMode = 'off'
let effects = false
/** 正在持续发声的模块：白噪音、节拍器、掌机 */
const steady = new Set<unknown>()

let silent: HTMLAudioElement | null = null
let idle: ReturnType<typeof setTimeout> | undefined

const native = () => (navigator as { audioSession?: { type: string } }).audioSession
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

function wanted(): SessionType {
  if (voice === 'talk') return 'play-and-record'
  return voice === 'listen' || steady.size || effects ? 'playback' : 'auto'
}

/** 半秒的 8kHz 单声道静音，现场拼出来，不占包体积也不发请求 */
function silentWav() {
  const samples = 4000, bytes = new Uint8Array(44 + samples).fill(0x80, 44), view = new DataView(bytes.buffer)
  const text = (at: number, value: string) => { for (let i = 0; i < value.length; i++) bytes[at + i] = value.charCodeAt(i) }
  text(0, 'RIFF'); view.setUint32(4, 36 + samples, true); text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, 8000, true); view.setUint32(28, 8000, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true)
  text(36, 'data'); view.setUint32(40, samples, true)
  return `data:audio/wav;base64,${btoa(String.fromCharCode(...bytes))}`
}
function openChannel() {
  if (document.hidden) return
  if (!silent) {
    silent = document.createElement('audio')
    silent.setAttribute('playsinline', '')
    silent.setAttribute('x-webkit-airplay', 'deny')
    // 会话只在它播放期间有效，所以这段时间里要循环；空闲后由下面的定时器停掉，不会一直放着
    silent.loop = true
    silent.src = silentWav()
  }
  // 第一次必须在用户手势里；被拒绝就等下一次触摸
  if (silent.paused) void silent.play().catch(() => {})
  clearTimeout(idle)
  if (!steady.size && voice !== 'listen') idle = setTimeout(closeChannel, IDLE_MS)
}
function closeChannel() { clearTimeout(idle); silent?.pause() }

/** 按当前的要求重新声明一次。来电、Siri 打断后系统可能改掉它，所以不比较旧值，直接再写 */
export function refreshAudioSession() {
  const type = wanted(), session = native()
  if (session) { try { session.type = type } catch { /* 不支持的取值，保持原样 */ } return }
  if (!isIOS()) return
  if (type === 'playback') openChannel(); else closeChannel()
}

/** 语音：没加入、只听、开着麦克风 */
export function setVoiceAudioMode(mode: VoiceAudioMode) { voice = mode; refreshAudioSession() }
/** 站点音效开着，而且用户已经触摸过页面 */
export function setEffectsAudible(on: boolean) { effects = on; refreshAudioSession() }
/** 持续发声的模块在播放期间占住通道，停止时放开；key 区分来源，重复调用无妨 */
export function keepAudioAlive(key: unknown, on: boolean) {
  if (on) steady.add(key); else if (!steady.delete(key)) return
  refreshAudioSession()
}
/** 刚发出一声短音效：把无声通道再留一会儿。有原生接口的系统不需要 */
export function touchAudioSession() { if (effects && !native() && isIOS()) openChannel() }

if (typeof document !== 'undefined') {
  // 切回前台时由 sound.ts 重新声明
  document.addEventListener('visibilitychange', () => { if (document.hidden) closeChannel() })
  window.addEventListener('pagehide', closeChannel)
}
