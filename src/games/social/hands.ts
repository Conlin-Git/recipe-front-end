/** 对面的手：把指针在公共区域里的位置发出去，和把收到的位置换算到自己屏幕上。协议是 relay 频道 hand，数据 {z, x, y} 或 null（收手）。 */
import { isOpenZone } from './handZones'

export interface Spot { /** 区域名 */ z: string; /** 在区域里的比例，0–1 */ x: number; y: number }
export const CHANNEL = 'hand'
/** 每秒最多 8 条 */
export const EVERY = 125
/** 手停这么久就收回 */
export const REST = 1000
/** 从一张牌滑到旁边一张会经过缝隙，这么久之内不算离开 */
const GRACE = 250

const clamp = (n: number) => Math.min(1, Math.max(0, n))
/**
 * 区域在屏幕上的范围。data-open-frame="x y w h" 只取元素里的一块（比例），给边框宽窄会变的棋盘用；
 * data-open-turn 表示我这边是倒过来摆的，换算时转 180 度。
 */
function frameOf(el: HTMLElement | SVGElement) {
  const r = el.getBoundingClientRect(), [x = 0, y = 0, w = 1, h = 1] = (el.dataset.openFrame ?? '').split(' ').filter(Boolean).map(Number)
  return { left: r.left + r.width * x, top: r.top + r.height * y, width: r.width * w, height: r.height * h, turn: el.dataset.openTurn !== undefined }
}
const zoneUnder = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement | SVGElement>('[data-open-zone]') ?? null

/** 屏幕上的一点落在哪块公共区域；不在任何公共区域里，或者被别的东西盖着，都是 null */
export function spotAt(kind: string, root: Element, x: number, y: number): Spot | null {
  const el = zoneUnder(x, y), z = el?.dataset.openZone
  if (!el || !root.contains(el) || !isOpenZone(kind, z)) return null
  const f = frameOf(el)
  if (!f.width || !f.height) return null
  const u = clamp((x - f.left) / f.width), v = clamp((y - f.top) / f.height), round = (n: number) => Math.round(n * 1000) / 1000
  return { z, x: round(f.turn ? 1 - u : u), y: round(f.turn ? 1 - v : v) }
}
/** 别人发来的位置换算到我的屏幕；我这边没有这块区域、滚出去了或被盖住，就不显示 */
export function placeOf(root: Element, spot: Spot): { x: number; y: number } | null {
  for (const el of root.querySelectorAll<HTMLElement | SVGElement>(`[data-open-zone="${spot.z}"]`)) {
    const f = frameOf(el)
    if (!f.width || !f.height) continue
    const x = f.left + f.width * (f.turn ? 1 - spot.x : spot.x), y = f.top + f.height * (f.turn ? 1 - spot.y : spot.y)
    // 贴边的点往里收一点再看盖没盖住，免得四舍五入正好落在边线外
    const cx = f.left + f.width / 2, cy = f.top + f.height / 2
    if (el.contains(document.elementFromPoint(x + Math.sign(cx - x), y + Math.sign(cy - y)))) return { x, y }
  }
  return null
}
/** 数据来自别人的浏览器，先查一遍。undefined 是看不懂，null 是收手 */
export function parseSpot(kind: string, data: unknown): Spot | null | undefined {
  if (data === null) return null
  const { z, x, y } = (data ?? {}) as Partial<Spot>
  return isOpenZone(kind, z) && Number.isFinite(x) && Number.isFinite(y) ? { z, x: clamp(x!), y: clamp(y!) } : undefined
}

/** 盯着 root 里的指针，按节奏把位置交给 send；手不动就没有定时器 */
export class HandSender {
  private point: { x: number; y: number } | null = null
  private movedAt = 0
  private sentAt = -Infinity
  private sent: Spot | null = null
  private lostAt = 0
  /** 这次按下是从公共区域外面开始的（比如从手牌里往外拖）：整段都不发 */
  private foreign = false
  private flushTimer: ReturnType<typeof setTimeout> | undefined
  private restTimer: ReturnType<typeof setTimeout> | undefined
  private on = false
  private readonly kind: string
  private readonly root: HTMLElement
  private readonly send: (spot: Spot | null) => void

  constructor(kind: string, root: HTMLElement, send: (spot: Spot | null) => void) {
    this.kind = kind
    this.root = root
    this.send = send
  }
  start() {
    if (this.on) return
    this.on = true
    this.root.addEventListener('pointerdown', this.down, { passive: true })
    this.root.addEventListener('pointermove', this.move, { passive: true })
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) this.root.addEventListener(type, this.up, { passive: true })
  }
  stop() {
    if (!this.on) return
    this.on = false
    this.root.removeEventListener('pointerdown', this.down)
    this.root.removeEventListener('pointermove', this.move)
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) this.root.removeEventListener(type, this.up)
    clearTimeout(this.flushTimer)
    clearTimeout(this.restTimer)
    this.flushTimer = this.restTimer = undefined
    this.point = null
    this.foreign = false
    if (this.sent) { this.sent = null; this.send(null) }
  }
  private readonly down = (e: PointerEvent) => {
    this.foreign = !spotAt(this.kind, this.root, e.clientX, e.clientY)
    this.move(e)
  }
  private readonly move = (e: PointerEvent) => {
    // 鼠标不按着也算；手指只有按着才有 pointermove
    if (this.foreign && e.buttons) { this.leave(); return }
    this.point = { x: e.clientX, y: e.clientY }
    this.movedAt = performance.now()
    this.restTimer ??= setTimeout(this.rest, REST)
    this.queue()
  }
  private readonly up = (e: PointerEvent) => {
    this.foreign = false
    // 鼠标松开按键时手还在桌上，离开牌桌才算走
    if (e.pointerType !== 'mouse' || e.type !== 'pointerup') this.leave()
  }
  private leave() { this.point = null; if (this.sent) this.queue() }
  private readonly rest = () => {
    const left = REST - (performance.now() - this.movedAt)
    if (left > 0) { this.restTimer = setTimeout(this.rest, left); return }
    this.restTimer = undefined
    this.leave()
  }
  private queue() { this.flushTimer ??= setTimeout(this.flush, Math.max(0, EVERY - (performance.now() - this.sentAt))) }
  /** 换算要量一次页面，所以放在这里按节奏做，不在每次指针移动时做 */
  private readonly flush = () => {
    this.flushTimer = undefined
    const now = performance.now(), spot = this.point && spotAt(this.kind, this.root, this.point.x, this.point.y)
    if (spot) this.lostAt = 0
    else if (!this.sent) return
    else if (this.point) {
      this.lostAt ||= now
      if (now - this.lostAt < GRACE) { this.flushTimer = setTimeout(this.flush, GRACE - (now - this.lostAt)); return }
    }
    if (spot && this.sent && spot.z === this.sent.z && Math.abs(spot.x - this.sent.x) + Math.abs(spot.y - this.sent.y) < 0.004) return
    this.sent = spot
    this.sentAt = now
    this.lostAt = 0
    this.send(spot)
  }
}
