/** RetroArch fceumm 核心的薄封装：启动、双手柄输入、即时存档与音画采集。核心与卡带都自托管。 */
import type { Nostalgist } from 'nostalgist'
import { idbDelete, idbGet, idbKeys, idbSet } from '../../utils/idb'

export const BUTTONS = ['a', 'b', 'select', 'start', 'up', 'down', 'left', 'right'] as const
export type NesButton = (typeof BUTTONS)[number]
export const maskOf = (buttons: Iterable<NesButton>) => { let m = 0; for (const b of buttons) m |= 1 << BUTTONS.indexOf(b); return m }

/** 键位同时用于真实键盘与程序注入；同屏双人时 1P 用左手区，2P 用方向键区。 */
const KEYS: Record<1 | 2, Record<NesButton, string>> = {
  1: { up: 'w', down: 's', left: 'a', right: 'd', a: 'k', b: 'j', start: 'enter', select: 'q' },
  2: { up: 'up', down: 'down', left: 'left', right: 'right', a: 'o', b: 'i', start: 'p', select: 'u' },
}
export const KEY_HELP = { 1: 'W A S D 移动 · K 是 A · J 是 B · 回车开始 · Q 选择', 2: '方向键移动 · O 是 A · I 是 B · P 开始 · U 选择' }

export interface Cartridge { id: string; name: string; note?: string; url?: string; file?: Blob }
export const BUILTIN: Cartridge[] = [
  { id: 'thwaite', name: 'Thwaite 小镇防空', note: '1–2 人协力 · GPL-3.0', url: '/nes/roms/thwaite.nes' },
  { id: 'croom', name: 'Concentration Room 翻牌', note: '1–2 人对战 · GPL-3.0', url: '/nes/roms/croom.nes' },
  { id: 'rfk', name: 'robotfindskitten 找小猫', note: '1–2 人同玩 · zlib', url: '/nes/roms/rfk.nes' },
]

const MAX_ROM = 4 * 1024 * 1024
export async function importRom(file: File): Promise<Cartridge> {
  if (file.size > MAX_ROM) throw new Error('文件太大，不像是 FC 卡带')
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer())
  if (head[0] !== 0x4e || head[1] !== 0x45 || head[2] !== 0x53 || head[3] !== 0x1a) throw new Error('这不是 .nes 卡带文件')
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))
  const id = `local-${[...digest.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('')}`
  const cart: Cartridge = { id, name: file.name.replace(/\.nes$/i, '').slice(0, 40), file: new Blob([await file.arrayBuffer()]) }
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

export class NesEmulator {
  private readonly nostalgist: Nostalgist
  readonly cart: Cartridge
  private readonly held: Record<1 | 2, number> = { 1: 0, 2: 0 }
  private readonly audio: MediaStreamTrack | null
  paused = false

  private constructor(nostalgist: Nostalgist, cart: Cartridge, audio: MediaStreamTrack | null) {
    this.nostalgist = nostalgist
    this.cart = cart
    this.audio = audio
  }

  static async launch(canvas: HTMLCanvasElement, cart: Cartridge): Promise<NesEmulator> {
    const { Nostalgist } = await import('nostalgist')
    // 模拟器没有公开音频输出，而且逐帧直连扬声器：在它创建 AudioContext 时把出口换成自己的增益节点，再分一路给推流
    const Native = window.AudioContext
    let tap: MediaStreamAudioDestinationNode | null = null
    window.AudioContext = class extends Native {
      constructor(options?: AudioContextOptions) {
        super(options)
        const out = this.createGain()
        out.connect(super.destination)
        tap = this.createMediaStreamDestination()
        out.connect(tap)
        Object.defineProperty(this, 'destination', { get: () => out })
      }
    }
    try {
      const config: Record<string, string | number | boolean> = { video_smooth: false, video_scale_integer: false, aspect_ratio_index: 24, rewind_enable: false, savestate_thumbnail_enable: true, notification_show_when_menu_is_alive: false, menu_enable_widgets: false, video_font_enable: false }
      for (const player of [1, 2] as const) for (const b of BUTTONS) config[`input_player${player}_${b}`] = KEYS[player][b]
      const nostalgist = await Nostalgist.launch({
        core: { name: 'fceumm', js: '/nes/fceumm_libretro.js', wasm: '/nes/fceumm_libretro.wasm' },
        rom: { fileName: `${cart.id}.nes`, fileContent: cart.file ?? cart.url! },
        element: canvas,
        size: { width: 768, height: 720 },
        style: { position: 'absolute', width: '', height: '', backgroundColor: 'transparent', zIndex: '' },
        respondToGlobalEvents: true,
        retroarchConfig: config,
        // 显示完整的 256×240，正好铺满 768×720（3 倍整数缩放，像素不糊）
        retroarchCoreConfig: { fceumm_overscan_h_left: '0', fceumm_overscan_h_right: '0', fceumm_overscan_v_top: '0', fceumm_overscan_v_bottom: '0', fceumm_overscan_v: 'disabled', fceumm_overscan_h: 'disabled' },
      } as Parameters<typeof Nostalgist.launch>[0])
      // 音频驱动可能晚于首帧才初始化，稍等再还原构造函数
      await new Promise((r) => setTimeout(r, 600))
      return new NesEmulator(nostalgist, cart, (tap as MediaStreamAudioDestinationNode | null)?.stream.getAudioTracks()[0] ?? null)
    } finally {
      window.AudioContext = Native
    }
  }

  /** 按位应用手柄状态，只对变化的按键发事件。 */
  setPad(player: 1 | 2, mask: number) {
    const changed = this.held[player] ^ mask
    if (!changed) return
    BUTTONS.forEach((button, i) => {
      if (!(changed & (1 << i))) return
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
  toggle() { this.paused = !this.paused; if (this.paused) this.nostalgist.pause(); else this.nostalgist.resume() }
  restart() { this.nostalgist.restart(); this.paused = false }
  exit() { try { this.nostalgist.exit({ removeCanvas: false }) } catch { /* 已退出 */ } }
}

/** 读取本机第一个物理手柄（标准布局），返回按键位图；没有手柄返回 null。 */
export function readGamepad(): number | null {
  const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected)
  if (!pad) return null
  const on = (i: number) => !!pad.buttons[i]?.pressed
  const [x = 0, y = 0] = pad.axes
  const list: NesButton[] = []
  if (on(0) || on(1)) list.push('a')
  if (on(2) || on(3)) list.push('b')
  if (on(8)) list.push('select')
  if (on(9)) list.push('start')
  if (on(12) || y < -0.5) list.push('up')
  if (on(13) || y > 0.5) list.push('down')
  if (on(14) || x < -0.5) list.push('left')
  if (on(15) || x > 0.5) list.push('right')
  return maskOf(list)
}
