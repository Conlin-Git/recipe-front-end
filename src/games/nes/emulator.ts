/** RetroArch 核心的薄封装：启动、双手柄输入、即时存档与音画采集。核心与卡带都自托管。 */
import type { Nostalgist } from 'nostalgist'
import { keepAudioAlive } from '../../design-system/audioSession'
import { audioContext } from '../../design-system/sound'
import { idbDelete, idbGet, idbKeys, idbSet } from '../../utils/idb'
import { BUTTONS, gamepadButtons, identify, maskOf, SYSTEMS, type System } from './systems'

export interface Cartridge { id: string; name: string; /** 早先存下的卡带没有这一项，都是 FC */ system?: System; note?: string; url?: string; file?: Blob }
export const systemOf = (cart: Cartridge) => SYSTEMS[cart.system ?? 'fc']
export const BUILTIN: Cartridge[] = [
  { id: 'thwaite', name: 'Thwaite 小镇防空', note: '1–2 人协力 · GPL-3.0', url: '/nes/roms/thwaite.nes' },
  { id: 'croom', name: 'Concentration Room 翻牌', note: '1–2 人对战 · GPL-3.0', url: '/nes/roms/croom.nes' },
  { id: 'rfk', name: 'robotfindskitten 找小猫', note: '1–2 人同玩 · zlib', url: '/nes/roms/rfk.nes' },
]

const MAX_ROM = Math.max(...Object.values(SYSTEMS).map((s) => s.maxSize))
export async function importRom(file: File): Promise<Cartridge> {
  if (file.size > MAX_ROM) throw new Error('文件太大，不像是卡带')
  const bytes = new Uint8Array(await file.arrayBuffer()), found = identify(file.name, bytes)
  if ('error' in found) throw new Error(found.error)
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const id = `local-${[...digest.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('')}`
  const cart: Cartridge = { id, system: found.system, name: file.name.replace(/\.\w+$/, '').slice(0, 40), file: new Blob([bytes]) }
  await idbSet('roms', id, cart)
  return cart
}
export async function localRoms(): Promise<Cartridge[]> {
  const list = await Promise.all((await idbKeys('roms')).map((k) => idbGet<Cartridge>('roms', k)))
  return list.filter((c): c is Cartridge => !!c)
}
export const removeRom = (id: string) => idbDelete('roms', id)

export interface SaveSlot { at: number; thumb?: Blob; state: Blob }
export const slotKey = (cart: string, slot: number) => `${cart}:${slot}`

/** 核心文件没有部署时尽早说清楚。开发服务器对不存在的文件会回首页，所以还要看类型 */
async function requireCore(js: string, tag: string) {
  const r = await fetch(js, { method: 'HEAD' }).catch(() => null)
  if (!r?.ok || !/javascript/.test(r.headers.get('content-type') ?? '')) throw new CoreMissing(`${tag} 核心还没有安装到这台服务器`)
}
export class CoreMissing extends Error {}

export class Emulator {
  private readonly nostalgist: Nostalgist
  readonly cart: Cartridge
  private readonly held: Record<1 | 2, number> = { 1: 0, 2: 0 }
  private readonly audio: MediaStreamTrack | null
  paused = false
  turbo = false

  private constructor(nostalgist: Nostalgist, cart: Cartridge, audio: MediaStreamTrack | null) {
    this.nostalgist = nostalgist
    this.cart = cart
    this.audio = audio
    keepAudioAlive(this, true)
  }

  static async launch(canvas: HTMLCanvasElement, cart: Cartridge): Promise<Emulator> {
    const spec = systemOf(cart), core = `/nes/${spec.core}_libretro`
    await requireCore(`${core}.js`, spec.tag)
    const { Nostalgist } = await import('nostalgist')
    // 模拟器没有公开音频输出，而且逐帧直连扬声器：在它创建 AudioContext 时把出口换成自己的增益节点，再分一路给推流
    audioContext() // 全站共用的那个先建好，不能在下面替换期间才建，否则会被当成模拟器的
    const Native = window.AudioContext
    let tap: MediaStreamAudioDestinationNode | null = null
    window.AudioContext = class extends Native {
      constructor(options?: AudioContextOptions) {
        super(options)
        const out = this.createGain()
        out.connect(super.destination)
        const mine = this.createMediaStreamDestination()
        out.connect(mine)
        // 这期间打开麦克风，语音也会新建 AudioContext，但它们不往扬声器输出：以真正用到出口的为准
        tap ??= mine
        Object.defineProperty(this, 'destination', { get: () => { tap = mine; return out } })
      }
    }
    try {
      const config: Record<string, string | number | boolean> = { video_smooth: false, video_scale_integer: false, aspect_ratio_index: 24, rewind_enable: false, savestate_thumbnail_enable: true, notification_show_when_menu_is_alive: false, menu_enable_widgets: false, video_font_enable: false, fastforward_ratio: 2 }
      for (const player of [1, 2] as const) for (const [button, key] of Object.entries(spec.keys[player] ?? {})) config[`input_player${player}_${button}`] = key
      const nostalgist = await Nostalgist.launch({
        core: { name: spec.core, js: `${core}.js`, wasm: `${core}.wasm` },
        rom: { fileName: `${cart.id}.${spec.ext[0]}`, fileContent: cart.file ?? cart.url! },
        element: canvas,
        size: { width: spec.width, height: spec.height },
        style: { position: 'absolute', width: '', height: '', backgroundColor: 'transparent', zIndex: '' },
        respondToGlobalEvents: true,
        retroarchConfig: config,
        retroarchCoreConfig: spec.config,
      } as Parameters<typeof Nostalgist.launch>[0])
      // 音频驱动可能晚于首帧才初始化，稍等再还原构造函数
      await new Promise((r) => setTimeout(r, 600))
      return new Emulator(nostalgist, cart, (tap as MediaStreamAudioDestinationNode | null)?.stream.getAudioTracks()[0] ?? null)
    } finally {
      window.AudioContext = Native
    }
  }

  /** 按位应用手柄状态，只对变化的按键发事件；这台主机没有的键忽略。 */
  setPad(player: 1 | 2, mask: number) {
    const changed = this.held[player] ^ mask, keys = systemOf(this.cart).keys[player]
    if (!changed || !keys) return
    BUTTONS.forEach((button, i) => {
      if (!(changed & (1 << i)) || !keys[button]) return
      if (mask & (1 << i)) this.nostalgist.pressDown({ button, player })
      else this.nostalgist.pressUp({ button, player })
    })
    this.held[player] = mask
  }
  capture(canvas: HTMLCanvasElement): MediaStream {
    const stream = canvas.captureStream(60)
    const video = stream.getVideoTracks()[0]
    if (video) video.contentHint = 'motion'
    if (this.audio) stream.addTrack(this.audio)
    return stream
  }
  async save(slot: number): Promise<SaveSlot> {
    const { state, thumbnail } = await this.nostalgist.saveState()
    const entry: SaveSlot = { at: Date.now(), state, ...(thumbnail ? { thumb: thumbnail } : {}) }
    await idbSet('states', slotKey(this.cart.id, slot), entry)
    return entry
  }
  async load(slot: number): Promise<boolean> {
    const entry = await idbGet<SaveSlot>('states', slotKey(this.cart.id, slot))
    if (!entry) return false
    await this.nostalgist.loadState(entry.state)
    return true
  }
  toggle() { this.paused = !this.paused; if (this.paused) this.nostalgist.pause(); else this.nostalgist.resume(); keepAudioAlive(this, !this.paused) }
  /** 2 倍速快进，再按一次恢复 */
  toggleTurbo() { this.turbo = !this.turbo; this.nostalgist.sendCommand('FAST_FORWARD') }
  restart() { this.nostalgist.restart(); this.paused = false; keepAudioAlive(this, true) }
  exit() { keepAudioAlive(this, false); try { this.nostalgist.exit({ removeCanvas: false }) } catch { /* 已退出 */ } }
}

/** 读取本机第一个物理手柄（标准布局），返回按键位图；没有手柄返回 null。 */
export function readGamepad(system: System): number | null {
  const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected)
  if (!pad) return null
  return maskOf(gamepadButtons(system, (i) => !!pad.buttons[i]?.pressed, pad.axes[0] ?? 0, pad.axes[1] ?? 0))
}
