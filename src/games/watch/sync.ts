/**
 * 放映室同步：只传「在看什么、播到哪、是否暂停」，不传输任何影音数据。
 * 进度以服务端时钟为基准换算，所以各端网络快慢不影响对齐。
 */
import type { RoomConnection } from '../core/connection'

export type WatchSource =
  | { kind: 'url'; url: string }
  | { kind: 'file'; name: string; size: number }
  | { kind: 'share'; by: string }
export interface WatchOptions { extVersion?: number; xBookmarks?: number; xLeadSec?: number }
export interface WatchState { bookmarks?: number[]; bookmarkRev?: number; rev: number; source: WatchSource | null; paused: boolean; position: number; at: number; rate: number; open: boolean }
type Packet = { k: 'ask' } | { k: 'state' | 'restore' | 'intent'; state: WatchState }

export const RATES = [0.75, 1, 1.25, 1.5, 2]
export const targetOf = (s: WatchState, now: number) => (s.paused ? s.position : s.position + ((now - s.at) / 1000) * s.rate)

/** 只接受 http/https；私有协议与脚本协议一律拒绝。 */
export function parseUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim())
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.href.length <= 2000 ? url.href : null
  } catch { return null }
}
function valid(s: WatchState): boolean {
  if (!s || !Number.isFinite(s.position) || !Number.isFinite(s.at) || !Number.isSafeInteger(s.rev) || s.rev < 0 || s.position < 0 || typeof s.open !== 'boolean' || typeof s.paused !== 'boolean' || !RATES.includes(s.rate)) return false
  if (!s.source) return s.source === null
  if (s.source.kind === 'url') return parseUrl(s.source.url) !== null
  if (s.source.kind === 'file') return typeof s.source.name === 'string' && s.source.name.length <= 200 && Number.isFinite(s.source.size)
  return s.source.kind === 'share' && typeof s.source.by === 'string'
}

export class WatchSync {
  state: WatchState = { rev: 0, source: null, paused: true, position: 0, at: Date.now(), rate: 1, open: true }
  private readonly conn: RoomConnection | null
  private readonly offs: Array<() => void> = []
  onChange: (state: WatchState, from: string | null) => void = () => {}

  readonly limit: number
  readonly lead: number
  constructor(conn: RoomConnection | null, options: WatchOptions = conn?.room.info?.options ?? {}) {
    const count = options.extVersion === 1 ? options.xBookmarks : 0
    this.limit = count === 3 || count === 5 ? count : 0
    this.lead = this.limit && (options.xLeadSec === 5 || options.xLeadSec === 10) ? options.xLeadSec : 0
    this.conn = conn
    if (!conn) return
    let host = conn.room.info?.host
    this.offs.push(
      conn.on('room', () => {
        if (host === conn.room.info?.host) return
        host = conn.room.info?.host
        conn.relay('watch', { k: 'ask' } satisfies Packet)
        if (conn.isHost && this.state.rev) conn.relay('watch', { k: 'state', state: this.state } satisfies Packet)
      }),
      conn.onRelay('watch', (data, from) => this.receive(data as Packet, from)),
      conn.on('welcome', () => {
        conn.relay('watch', { k: 'ask' } satisfies Packet)
        // 房主断线那几秒按的暂停、拖动没发出去：连回来再说一遍。别人手里更新的会忽略旧的
        if (conn.isHost && this.state.rev) conn.relay('watch', { k: 'state', state: this.state } satisfies Packet)
      }),
    )
    conn.relay('watch', { k: 'ask' } satisfies Packet)
  }
  now() { return this.conn?.now() ?? Date.now() }
  /** 房主始终可以控制；其他人看「大家都能控制」开关。 */
  get canControl() { return !this.conn || this.conn.isHost || this.state.open }
  available(duration: number) {
    return !!this.limit && !!this.state.source && this.state.source.kind !== 'share' && Number.isFinite(duration) && duration > 0
  }
  private markChange(bookmarks: number[]) {
    this.commit({ bookmarks, bookmarkRev: (this.state.bookmarkRev ?? 0) + 1, position: targetOf(this.state, this.now()) })
  }
  mark(position: number, duration: number) {
    if ((this.conn && !this.conn.isHost) || !this.available(duration) || !Number.isFinite(position) || position < 0 || position > duration) return
    const list = this.state.bookmarks ?? []
    const at = Math.floor(position)
    if (list.length < this.limit && !list.includes(at)) this.markChange([...list, at].sort((a, b) => a - b))
  }
  remove(at: number) {
    if ((this.conn && !this.conn.isHost) || !this.state.bookmarks?.includes(at)) return
    this.markChange(this.state.bookmarks.filter(x => x !== at))
  }
  revisit(at: number, lead = false) {
    if (this.canControl && this.state.bookmarks?.includes(at)) this.update({ position: Math.max(0, at - (lead ? this.lead : 0)) })
  }
  update(patch: Partial<Omit<WatchState, 'rev' | 'at' | 'bookmarks' | 'bookmarkRev'>>) {
    const changed = patch.source !== undefined && JSON.stringify(patch.source) !== JSON.stringify(this.state.source)
    this.commit(changed && this.limit ? { ...patch, bookmarks: [], bookmarkRev: (this.state.bookmarkRev ?? 0) + 1 } : patch)
  }
  private commit(patch: Partial<WatchState>) {
    if (!this.canControl) return
    const state = { ...this.state, ...patch, rev: this.state.rev + 1, at: this.now() }
    if (!valid(state)) return
    if (this.conn && !this.conn.isHost) {
      const host = this.conn.room.info?.host
      if (host) this.conn.relay('watch', { k: 'intent', state } satisfies Packet, host)
      return
    }
    this.state = state
    this.conn?.relay('watch', { k: 'state', state: this.state } satisfies Packet)
    this.onChange(this.state, null)
  }
  private receive(packet: Packet, from: string) {
    if (packet?.k === 'ask') {
      // 平时由房主回答；房主自己刷新后手里是空的，要靠其他人还给他
      if (this.state.rev > 0 && (this.conn!.isHost || from === this.conn!.room.info?.host)) this.conn!.relay('watch', { k: this.conn!.isHost ? 'state' : 'restore', state: this.state } satisfies Packet, from)
      return
    }
    if (!packet || !['state', 'restore', 'intent'].includes(packet.k) || !valid(packet.state)) return
    const conn = this.conn!, host = conn.room.info?.host
    if (packet.k === 'intent') {
      if (!conn.isHost) return
      // 同一版本仅第一个请求生效。后到者收回执并对齐，访客不写开关和书签。
      if (!this.state.open || packet.state.rev !== this.state.rev + 1) {
        conn.relay('watch', { k: 'state', state: this.state } satisfies Packet, from)
        return
      }
      const { source, paused, rate } = packet.state
      this.update({ source, paused, rate, position: targetOf(packet.state, this.now()) })
      return
    }
    const restoring = packet.k === 'restore'
    if (restoring ? !conn.isHost || packet.state.rev <= this.state.rev : from !== host || packet.state.rev < this.state.rev) return
    const next = packet.state
    if (this.limit) {
      const marks = next.bookmarks ?? []
      const rev = next.bookmarkRev ?? 0
      if (!Array.isArray(marks) || marks.length > this.limit || marks.some(x => !Number.isSafeInteger(x) || x < 0) ||
          new Set(marks).size !== marks.length || !Number.isSafeInteger(rev) || rev < 0 ||
          (marks.length && (!next.source || next.source.kind === 'share'))) return
      if (rev < (this.state.bookmarkRev ?? 0)) return
      this.state = { ...next, bookmarks: marks, bookmarkRev: rev }
    } else {
      const { bookmarks, bookmarkRev, ...playback } = next
      this.state = playback
    }
    if (restoring) conn.relay('watch', { k: 'state', state: this.state } satisfies Packet)
    this.onChange(this.state, from)
  }
  dispose() { this.offs.forEach((off) => off()) }
}
