/** 三种主机的差异都收在这里：卡带格式、核心、画面尺寸、按键与键位。纯数据，不引用界面。 */
export type System = 'fc' | 'gba' | 'sfc'
/** 按位编码的顺序就是数组顺序。前 8 个是最早的 FC 手柄，不能挪动：新旧版本的房主和 2P 靠它互通 */
export const BUTTONS = ['a', 'b', 'select', 'start', 'up', 'down', 'left', 'right', 'x', 'y', 'l', 'r'] as const
export type PadButton = (typeof BUTTONS)[number]
export const maskOf = (buttons: Iterable<PadButton>) => { let m = 0; for (const b of buttons) m |= 1 << BUTTONS.indexOf(b); return m }
type Keys = Partial<Record<PadButton, string>>

export interface SystemSpec {
  id: System
  name: string
  /** 标签与外壳上的短名 */
  tag: string
  ext: string[]
  core: string
  /** 设计画布：原生分辨率的整数倍，像素不糊 */
  width: number
  height: number
  /** 能不能两个人玩：GBA 是单人掌机，进房间的朋友只能看 */
  two: boolean
  /** 支持 2 倍速快进 */
  turbo: boolean
  maxSize: number
  /** RetroArch 键名，同时用于真实键盘与程序注入。同屏双人时 1P 用左手区，2P 用方向键区 */
  keys: { 1: Keys; 2?: Keys }
  help: { 1: string; 2?: string }
  config: Record<string, string>
}
const MB = 1024 * 1024
const MOVE = { up: 'w', down: 's', left: 'a', right: 'd' }, ARROWS = { up: 'up', down: 'down', left: 'left', right: 'right' }
export const SYSTEMS: Record<System, SystemSpec> = {
  fc: {
    id: 'fc', name: '红白机', tag: 'FC', ext: ['nes'], core: 'fceumm', width: 768, height: 720, two: true, turbo: false, maxSize: 4 * MB,
    keys: { 1: { ...MOVE, a: 'k', b: 'j', start: 'enter', select: 'q' }, 2: { ...ARROWS, a: 'o', b: 'i', start: 'p', select: 'u' } },
    help: { 1: 'W A S D 移动 · K 是 A · J 是 B · 回车开始 · Q 选择', 2: '方向键移动 · O 是 A · I 是 B · P 开始 · U 选择' },
    // 显示完整的 256×240，正好铺满画布
    config: { fceumm_overscan_h_left: '0', fceumm_overscan_h_right: '0', fceumm_overscan_v_top: '0', fceumm_overscan_v_bottom: '0', fceumm_overscan_v: 'disabled', fceumm_overscan_h: 'disabled' },
  },
  gba: {
    id: 'gba', name: 'GBA 掌机', tag: 'GBA', ext: ['gba'], core: 'mgba', width: 960, height: 640, two: false, turbo: true, maxSize: 32 * MB,
    keys: { 1: { ...MOVE, a: 'k', b: 'j', l: 'q', r: 'e', start: 'enter', select: 'backspace' } },
    help: { 1: 'W A S D 移动 · K 是 A · J 是 B · Q / E 是 L / R · 回车开始 · 退格选择' },
    config: { mgba_skip_bios: 'ON' },
  },
  sfc: {
    id: 'sfc', name: '超级任天堂', tag: 'SFC', ext: ['sfc', 'smc'], core: 'snes9x', width: 768, height: 672, two: true, turbo: false, maxSize: 6 * MB + 512,
    keys: { 1: { ...MOVE, y: 'j', b: 'k', x: 'i', a: 'l', l: 'q', r: 'e', start: 'enter', select: 'backspace' }, 2: { ...ARROWS, y: 'n', b: 'm', x: 'comma', a: 'period', l: 'o', r: 'p', start: 'slash', select: 'semicolon' } },
    help: { 1: 'W A S D 移动 · J K I L 是 Y B X A · Q / E 是 L / R · 回车开始 · 退格选择', 2: '方向键移动 · N M , . 是 Y B X A · O / P 是 L / R · / 开始 · ; 选择' },
    config: { snes9x_overscan: 'enabled' },
  },
}
/** 机种名来自别人的浏览器：只认上面自己写着的三种 */
export const isSystem = (v: unknown): v is System => typeof v === 'string' && Object.hasOwn(SYSTEMS, v)
export const SYSTEM_LIST = Object.values(SYSTEMS)
export const ACCEPT = SYSTEM_LIST.flatMap((s) => s.ext.map((e) => `.${e}`)).join(',')

/** 按后缀认主机，再看文件头确认，避免改了后缀的文件把模拟器弄崩。返回错误说明或主机 */
export function identify(name: string, bytes: Uint8Array): { system: System } | { error: string } {
  const ext = name.split('.').at(-1)?.toLowerCase() ?? '', spec = SYSTEM_LIST.find((s) => s.ext.includes(ext))
  if (!spec) return { error: `只支持 ${ACCEPT.replaceAll(',', '、')} 卡带文件` }
  if (bytes.length > spec.maxSize) return { error: `文件太大，不像是 ${spec.tag} 卡带` }
  const ok = spec.id === 'fc' ? bytes[0] === 0x4e && bytes[1] === 0x45 && bytes[2] === 0x53 && bytes[3] === 0x1a
    // GBA 头部 0xB2 固定是 0x96；SFC 没有魔数，只能看大小：32KB 的整数倍，可能多 512 字节的拷贝机文件头
    : spec.id === 'gba' ? bytes.length >= 0xc0 && bytes[0xb2] === 0x96
      : bytes.length >= 32 * 1024 && (bytes.length % (32 * 1024) === 0 || bytes.length % (32 * 1024) === 512)
  return ok ? { system: spec.id } : { error: `这不是有效的 ${spec.tag} 卡带文件` }
}

const CODES: Record<string, string> = { enter: 'Enter', backspace: 'Backspace', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', comma: 'Comma', period: 'Period', slash: 'Slash', semicolon: 'Semicolon' }
/** 2P 在自己电脑上用的键盘表：左手区与方向键区都认，两套不冲突的键都能用 */
export function remoteKeys(system: System): Record<string, PadButton> {
  const { keys } = SYSTEMS[system], out: Record<string, PadButton> = {}
  for (const set of [keys[2] ?? {}, keys[1]]) for (const [button, key] of Object.entries(set)) out[CODES[key] ?? `Key${key.toUpperCase()}`] = button as PadButton
  return out
}
/** 物理手柄（标准布局）→ 按键 */
export function gamepadButtons(system: System, on: (i: number) => boolean, x: number, y: number): PadButton[] {
  const face: Array<[number, PadButton]> = system === 'sfc' ? [[0, 'b'], [1, 'a'], [2, 'y'], [3, 'x']] : [[0, 'a'], [1, 'a'], [2, 'b'], [3, 'b']]
  const list = [...face, [8, 'select'], [9, 'start'], ...(system === 'fc' ? [] : [[4, 'l'], [5, 'r']])] as Array<[number, PadButton]>
  const held = list.filter(([i]) => on(i)).map(([, b]) => b)
  if (on(12) || y < -0.5) held.push('up')
  if (on(13) || y > 0.5) held.push('down')
  if (on(14) || x < -0.5) held.push('left')
  if (on(15) || x > 0.5) held.push('right')
  return held
}

/** 按键包：4 字节序号 + 低 8 位 + 高 8 位。低位在前，只认 5 字节的旧版房主照样能读到 FC 的八个键 */
export function packInput(seq: number, mask: number): Uint8Array<ArrayBuffer> {
  const packet = new Uint8Array(new ArrayBuffer(6))
  new DataView(packet.buffer).setUint32(0, seq)
  packet[4] = mask & 255
  packet[5] = mask >> 8
  return packet
}
export function readInput(data: ArrayBuffer): { seq: number; mask: number } | null {
  if (data.byteLength < 5) return null
  const view = new DataView(data)
  return { seq: view.getUint32(0), mask: view.getUint8(4) | (data.byteLength > 5 ? view.getUint8(5) << 8 : 0) }
}
