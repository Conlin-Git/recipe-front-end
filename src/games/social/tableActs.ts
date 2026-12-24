/**
 * 联机桌边的小动作：敲敲桌子、折纸飞机传话、散场前碰杯。走房间的临时转发，不落库。
 *
 * 转发不会回给自己，自己那份当场就演。别人发来的一律当外来数据核对：坐标收进屏幕，传话只认预设的编号
 * （不收文字，免得绕过脏话过滤和禁言），屏蔽了谁就不看谁的，同一个人同一种动作两秒最多一次。
 */
import { shallowReactive, type InjectionKey, type ShallowRef } from 'vue'
import { keepCheer } from '../../utils/cheers'
import type { RoomConnection } from '../core/connection'

export const CHANNEL = 'table_act'
export const EVERY_MS = 2000
/** 收的时候松一点：两头卡得一样紧，网络稍有抖动，规规矩矩发来的也会被当成刷屏丢掉 */
const HEAR_MS = 1500
/** 刷新以后还要认得这一局是几点收的 */
const ENDED = 'fz_ended'
export const PLANE_LINES = [
  { id: 'nice', text: '这手妙啊！' }, { id: 'hurry', text: '茶都凉啦，快出呀' }, { id: 'think', text: '不急，你慢慢想' }, { id: 'lucky', text: '借我点手气' },
  { id: 'spot', text: '我看穿你了' }, { id: 'truce', text: '这局先结个盟？' }, { id: 'sorry', text: '手滑了，别记仇' }, { id: 'again', text: '再来一局！' },
] as const
export type PlaneLine = (typeof PLANE_LINES)[number]['id']
const lineText = (id: unknown) => PLANE_LINES.find((l) => l.id === id)?.text

export type TableAct =
  | { kind: 'knock'; key: string; name: string; /** 占屏幕的比例，0–1 */ x: number; y: number }
  | { kind: 'plane'; key: string; from: string; name: string; to: string; text: string }
  | { kind: 'clink'; key: string; names: [string, string] }

export class TableActs {
  /** raised：我举杯了；toasted：我碰过了；calling：先举杯等着的那个人；resting：纸飞机还在折 */
  readonly state = shallowReactive({ raised: false, toasted: false, calling: '', resting: false })
  private readonly conn: RoomConnection
  private readonly muted: ReadonlySet<string>
  private readonly listeners = new Set<(act: TableAct) => void>()
  private readonly offs: Array<() => void>
  private readonly last = new Map<string, number>()
  private readonly cheers = new Set<string>()
  private round = -1
  /** 这一局什么时候收的，票根册靠它对上是哪张票 */
  private endedAt = 0
  private serial = 0
  private rest: ReturnType<typeof setTimeout> | undefined

  constructor(conn: RoomConnection, muted: ReadonlySet<string> = new Set()) {
    this.conn = conn
    this.muted = muted
    this.offs = [
      conn.onRelay(CHANNEL, (data, from, name) => this.receive(data, String(from), String(name || '有人').slice(0, 12))),
      conn.on('state', (m) => { this.sync(); if (m.result) this.ended() }),
      conn.on('welcome', (m) => { this.sync(); if (m.result) this.ended() }),
      conn.on('room', () => { this.sync(); this.settle() }),
    ]
    this.sync()
  }
  /** 记下收局的时刻。刷新、重连回来时结果早就出了，要用当时记下的那个，票根才对得上 */
  private ended() {
    if (this.endedAt) return
    const mark = `${this.conn.code}:${this.round}`
    try { const [at, of] = (sessionStorage.getItem(ENDED) ?? '').split('|'); if (of === mark && Number(at)) { this.endedAt = Number(at); return } } catch { /* 读不了就按现在算 */ }
    this.endedAt = this.conn.now()
    try { sessionStorage.setItem(ENDED, `${this.endedAt}|${mark}`) } catch { /* 只影响刷新以后碰杯的小戳 */ }
  }
  onAct(fn: (act: TableAct) => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  private emit(act: TableAct) { for (const fn of [...this.listeners]) fn(act) }
  private key() { return `act-${++this.serial}` }
  /** 这一局已经收了。别人的结果和我的几乎同时到，等他点得到按钮时我这边早就有了 */
  private get over() { return this.round >= 0 && (this.endedAt > 0 || this.conn.room.info?.status === 'finished') }
  /** 换了一局、回到等待室：杯子收走 */
  private sync() {
    const info = this.conn.room.info, round = !info || info.status === 'waiting' ? -1 : info.round
    if (round === this.round) return
    this.round = round
    this.endedAt = 0
    this.cheers.clear()
    Object.assign(this.state, { raised: false, toasted: false, calling: '' })
  }
  /** 刚做过同一种动作就返回 false */
  private paced(who: string, what: string, every = HEAR_MS) {
    const key = `${who}|${what}`, now = performance.now()
    if (now - (this.last.get(key) ?? -Infinity) < every) return false
    this.last.set(key, now)
    return true
  }
  private send(data: Record<string, unknown>, to?: string) { return this.conn.relay(CHANNEL, data, to) }

  // ---- 我来做 ----
  /** 桌子这边已经响过了，这里只管传给别人 */
  knock(x: number, y: number) { if (this.paced(this.me, 'knock', EVERY_MS)) this.send({ k: 'knock', x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 }) }
  plane(to: string, line: PlaneLine): boolean {
    const text = lineText(line)
    if (!text || this.state.resting || !this.send({ k: 'plane', to, line })) return false
    this.state.resting = true
    clearTimeout(this.rest)
    this.rest = setTimeout(() => { this.state.resting = false }, EVERY_MS)
    this.emit({ kind: 'plane', key: this.key(), from: this.me, name: '你', to, text })
    return true
  }
  /** 举杯。桌上没有别的真人就自己碰一个；没传出去返回 false，可以再点 */
  cheer(): boolean {
    this.sync()
    if (!this.over || this.state.raised) return true
    const sent = this.send({ k: 'cheer', round: this.round })
    if (!sent && this.company) return false
    this.state.raised = true
    this.cheers.add(this.me)
    this.settle()
    return true
  }

  // ---- 别人做的 ----
  private receive(data: unknown, from: string, name: string) {
    if (!data || typeof data !== 'object' || this.muted.has(from)) return
    const d = data as Record<string, unknown>
    if (d.k === 'knock') {
      if (typeof d.x !== 'number' || typeof d.y !== 'number' || !Number.isFinite(d.x + d.y) || !this.paced(from, 'knock')) return
      const inside = (n: number) => Math.min(1, Math.max(0, n))
      this.emit({ kind: 'knock', key: this.key(), name, x: inside(d.x), y: inside(d.y) })
    } else if (d.k === 'plane') {
      const text = lineText(d.line)
      if (!text || typeof d.to !== 'string' || d.to === from || !this.nameOf(d.to) || !this.paced(from, 'plane')) return
      this.emit({ kind: 'plane', key: this.key(), from, name, to: d.to, text })
    } else if (d.k === 'cheer') {
      this.sync()
      // 上一局晚到的、还没打完就来的、只在旁边看的都不算
      if (!this.over || d.round !== this.round || !this.players.some((s) => s.id === from)) return
      const known = this.cheers.has(from)
      this.cheers.add(from)
      // 他可能刚重连、没听见我先举的那一下：单独回他一声，回声不再回
      if (this.state.raised && d.back !== true && this.paced(from, 'cheer')) this.send({ k: 'cheer', round: this.round, back: true }, from)
      if (!known) this.settle(from)
    }
  }
  private get me() { return this.conn.room.you }
  /** 坐在桌边的真人 */
  private get players() { return (this.conn.room.info?.seats ?? []).filter((s) => s.kind === 'human') }
  private get company() { return this.players.some((s) => s.id !== this.me && s.connected) }
  nameOf(id: string) {
    if (id === this.me) return '你'
    const info = this.conn.room.info
    return [...(info?.seats ?? []).filter((s) => s.kind !== 'empty'), ...(info?.spectators ?? [])].find((p) => p.id === id)?.name ?? ''
  }
  /** 看看能不能碰了。late 是刚举杯的那个人，每多一个人举杯就再碰一回 */
  private settle(late?: string) {
    const others = [...this.cheers].filter((id) => id !== this.me)
    if (!late && this.state.toasted) return
    if (this.state.raised) {
      const mate = late ?? others.at(-1)
      if (!mate && this.company) return // 等人来碰
      if (!this.state.toasted) { this.state.toasted = true; keepCheer(this.conn.room.info!.kind, this.endedAt || this.conn.now()) }
      return this.emit({ kind: 'clink', key: this.key(), names: ['你', mate ? this.nameOf(mate) || '朋友' : '方糖'] })
    }
    if (!late) return
    // 我还没举：只有一个人时是在等人，两个人以上是他们先碰了
    this.state.calling = this.nameOf(late) || '有人'
    if (others.length > 1) this.emit({ kind: 'clink', key: this.key(), names: [this.nameOf(others.at(-2)!) || '朋友', this.nameOf(late) || '朋友'] })
  }
  dispose() { this.offs.forEach((off) => off()); this.listeners.clear(); clearTimeout(this.rest) }
}
export const ACTS: InjectionKey<Readonly<ShallowRef<TableActs | null>>> = Symbol('table-acts')

// ---------------- 纸飞机怎么飞 ----------------
export interface Spot { x: number; y: number }
/** 三次贝塞尔：先往上抛一道弧再滑下去。返回整段关键帧，交给浏览器放，机头始终沿着飞的方向 */
export function flightPath(a: Spot, b: Spot, bounds: { w: number; h: number }, steps = 26) {
  const dx = b.x - a.x, dy = b.y - a.y, far = Math.hypot(dx, dy) || 1, lift = Math.min(170, Math.max(56, far * 0.34))
  // 垂直于连线、朝上的那一侧；上下飞的时候朝屏幕中间那一侧
  let nx = -dy / far, ny = dx / far
  if (Math.abs(ny) > 0.25 ? ny > 0 : nx * (bounds.w / 2 - (a.x + b.x) / 2) < 0) { nx = -nx; ny = -ny }
  const inside = (x: number, y: number): Spot => ({ x: Math.min(bounds.w - 12, Math.max(12, x)), y: Math.min(bounds.h - 12, Math.max(12, y)) })
  const c = inside(a.x + dx * 0.28 + nx * lift, a.y + dy * 0.28 + ny * lift), d = inside(a.x + dx * 0.74 + nx * lift * 0.8, a.y + dy * 0.74 + ny * lift * 0.8)
  const mirror = dx < 0 ? -1 : 1
  let last: number | null = null
  const frames = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps, u = 1 - t
    const x = u ** 3 * a.x + 3 * u * u * t * c.x + 3 * u * t * t * d.x + t ** 3 * b.x, y = u ** 3 * a.y + 3 * u * u * t * c.y + 3 * u * t * t * d.y + t ** 3 * b.y
    const vx = u * u * (c.x - a.x) + 2 * u * t * (d.x - c.x) + t * t * (b.x - d.x), vy = u * u * (c.y - a.y) + 2 * u * t * (d.y - c.y) + t * t * (b.y - d.y)
    let turn = (Math.atan2(vy, vx) * 180) / Math.PI
    // 跨过正负 180 度时接着转，不能突然倒着打一圈
    if (last !== null) turn += Math.round((last - turn) / 360) * 360
    last = turn
    return { x, y, turn }
  })
  return { frames, mirror, duration: Math.round(Math.min(1300, Math.max(720, 560 + far * 0.6))) }
}
