/**
 * 快捷语音播放器：每套方言是一条合成好的音频，按清单里的起止时间播其中一段。
 *
 * 同一时间只放一句，正在放时最多再排一句，后来的顶掉先排的；同一个人 2.5 秒内连点同一句只算一次。
 * 声音直接接到扬声器，不经过音效总线，所以压低音效时语音不受影响。
 */
import { reactive, watch } from 'vue'
import manifest from '../games/social/voice-manifest.json'
import { PACKS, type PackId, type PhraseId } from '../games/social/phrases'
import { audioContext, duck, soundOn } from './sound'

/** original 听对方选的方言；mine 全部换成我喜欢的方言；off 不听快捷语音 */
export type VoiceMode = 'original' | 'mine' | 'off'
export interface PhraseRequest { pack: PackId; id: PhraseId; /** 谁说的，用来算冷却 */ from: string; /** -1 最左，1 最右 */ pan?: number }

const STORAGE_KEY = 'afu_voice_pack'
const MODES: VoiceMode[] = ['original', 'mine', 'off']
const COOLDOWN_MS = 2500
/** 从收到到能放超过这么久（网太慢）就算了，迟到的起哄只会让人莫名其妙 */
const STALE_MS = 8000
const VOLUME = 0.9

type Entry = { webm: string; mp3: string; phrases: Record<string, number[]> }
const files = manifest.packs as unknown as Record<string, Entry | undefined>

function readPref(): { mode: VoiceMode; pack: PackId } {
  const pref: { mode: VoiceMode; pack: PackId } = { mode: 'original', pack: 'mandarin' }
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<typeof pref> | null
    if (saved?.mode && MODES.includes(saved.mode)) pref.mode = saved.mode
    if (saved?.pack && PACKS.some((p) => p.id === saved.pack)) pref.pack = saved.pack
  } catch { /* 没存过、存坏了或不可读，都用默认值 */ }
  return pref
}
/** 收听偏好；pack 同时是我发送时用的方言 */
export const voicePref = reactive(readPref())
watch(voicePref, (pref) => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(pref)) } catch { /* 不可写时只在本次生效 */ }
})

/** 解码后一套约 8MB：只留最近用过的几套，排在前面的最久没用 */
const MAX_PACKS = 3
const buffers = new Map<PackId, Promise<AudioBuffer | null>>()
/** 这台设备解不了 webm，后面的方言直接用 mp3，不再白下载一次 */
let mp3Only = false

async function download(url: string): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(url)
    return res.ok ? await res.arrayBuffer() : null
  } catch { return null }
}
async function decode(bytes: ArrayBuffer | null): Promise<AudioBuffer | null> {
  try { return bytes && await audioContext().decodeAudioData(bytes) } catch { return null }
}

async function fetchPack(entry: Entry): Promise<AudioBuffer | null> {
  if (!mp3Only) {
    const bytes = await download(entry.webm)
    const buffer = await decode(bytes)
    if (buffer) return buffer
    if (bytes) mp3Only = true
  }
  return decode(await download(entry.mp3))
}

function load(pack: PackId): Promise<AudioBuffer | null> {
  const entry = files[pack]
  if (!entry) return Promise.resolve(null)
  let task = buffers.get(pack)
  if (!task) {
    // 失败不留缓存，下次还能重试；下载途中可能已经被挤掉又重新下过，只删自己那一份
    const mine: Promise<AudioBuffer | null> = fetchPack(entry).then((buffer) => { if (!buffer && buffers.get(pack) === mine) buffers.delete(pack); return buffer })
    task = mine
  }
  buffers.delete(pack)
  buffers.set(pack, task)
  if (buffers.size > MAX_PACKS) buffers.delete(buffers.keys().next().value!)
  return task
}

/** 离开房间时用：只留自己那套方言，其余的内存还给系统 */
export function releasePacks() {
  for (const pack of [...buffers.keys()]) if (pack !== voicePref.pack) buffers.delete(pack)
}

/** 提前下载并解码一套方言，请在用户点开面板之类的手势里调用 */
export async function preloadPack(pack: PackId): Promise<boolean> {
  return !!(await load(pack))
}

interface Job { req: PhraseRequest; pack: PackId; at: number; done: (played: boolean) => void }
interface Voice { stop: () => void }
let active: Job | null = null
let voice: Voice | null = null
let waiting: Job | null = null
const lastSaid = new Map<string, number>()

function allowed() {
  return soundOn.value && voicePref.mode !== 'off' && !document.hidden
}

/**
 * 播一句。返回 true 表示真的放出来了（排队的等轮到它时才有结果）；
 * 静音、冷却中、被后来的顶掉、加载失败、浏览器还没解锁声音都返回 false，不会抛错。
 */
export function playPhrase(req: PhraseRequest): Promise<boolean> {
  const pack = voicePref.mode === 'mine' ? voicePref.pack : req.pack
  if (!allowed() || !files[pack]?.phrases[req.id]) return Promise.resolve(false)
  const now = Date.now(), key = `${req.from}\n${req.id}`
  if (now - (lastSaid.get(key) ?? -Infinity) < COOLDOWN_MS) return Promise.resolve(false)
  for (const [k, at] of lastSaid) if (now - at >= COOLDOWN_MS) lastSaid.delete(k)
  lastSaid.set(key, now)
  return new Promise((done) => {
    const job: Job = { req, pack, at: now, done }
    if (!active) return void run(job)
    waiting?.done(false)
    waiting = job
  })
}

async function run(job: Job) {
  active = job
  const buffer = await load(job.pack)
  const ac = buffer && active === job ? await running() : null
  if (active !== job) return // 等待期间被 stopPhrases 取消，结果已经给过了
  const started = !!ac && !!buffer && allowed() && Date.now() - job.at < STALE_MS && start(ac, buffer, job)
  job.done(started)
  if (!started) {
    lastSaid.delete(`${job.req.from}\n${job.req.id}`)
    next(job)
  }
}

/** 刚切回前台时声音可能还没醒，等一小会儿；从没有过用户手势时会一直醒不来，直接放弃，不攒到解锁后补播 */
async function running(): Promise<AudioContext | null> {
  try {
    const ac = audioContext()
    if (ac.state !== 'running') await Promise.race([ac.resume(), new Promise((r) => setTimeout(r, 300))])
    return (ac.state as string) === 'running' ? ac : null
  } catch { return null }
}

function start(ac: AudioContext, buffer: AudioBuffer, job: Job): boolean {
  const [from = 0, to = 0] = files[job.pack]!.phrases[job.req.id]!
  try {
    const source = ac.createBufferSource(), gain = ac.createGain()
    source.buffer = buffer
    gain.gain.value = VOLUME
    source.connect(gain)
    let tail: AudioNode = gain
    // 老版本 Safari 没有 StereoPannerNode，退回正中
    if (job.req.pan && ac.createStereoPanner) {
      const panner = ac.createStereoPanner()
      panner.pan.value = Math.min(1, Math.max(-1, job.req.pan)) * 0.6
      gain.connect(panner)
      tail = panner
    }
    tail.connect(ac.destination)
    let over = false
    const finish = () => {
      if (over) return
      over = true
      clearTimeout(guard)
      source.onended = null
      duck('phrase', false)
      voice = null
      next(job)
      setTimeout(() => tail.disconnect(), 200)
    }
    source.onended = finish
    source.start(0, from, to - from)
    // 播放中途声音被系统打断时不会有 onended，靠定时器兜底，免得后面的永远排不上
    const guard = setTimeout(finish, (to - from) * 1000 + 1500)
    duck('phrase', true)
    voice = {
      stop() {
        // 停不下来也要收尾，否则音效会一直被压低
        try {
          gain.gain.setTargetAtTime(0, ac.currentTime, 0.015)
          source.stop(ac.currentTime + 0.08)
        } catch { /* 已经停了 */ }
        finish()
      },
    }
    return true
  } catch { return false }
}

function next(job: Job) {
  if (active !== job) return
  active = null
  const queued = waiting
  waiting = null
  if (queued) void run(queued)
}

/** 立刻停下并清空排队：离开房间、关掉声音、页面切到后台时用 */
export function stopPhrases() {
  waiting?.done(false)
  waiting = null
  if (voice) voice.stop()
  else if (active) { active.done(false); active = null }
}

watch([soundOn, () => voicePref.mode], () => { if (!soundOn.value || voicePref.mode === 'off') stopPhrases() }, { flush: 'sync' })
document.addEventListener('visibilitychange', () => { if (document.hidden) stopPhrases() })
