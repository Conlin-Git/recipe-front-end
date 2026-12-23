/**
 * 放映室同步：只传「在看什么、播到哪、是否暂停」，不传输任何影音数据。
 * 进度以服务端时钟为基准换算，所以各端网络快慢不影响对齐。
 */
import type { RoomConnection } from '../core/connection'

export type WatchSource =
  | { kind: 'url'; url: string }
  | { kind: 'file'; name: string; size: number }
  | { kind: 'share'; by: string }
export interface WatchState { rev: number; source: WatchSource | null; paused: boolean; position: number; at: number; rate: number; open: boolean }
type Packet = { k: 'ask' } | { k: 'state'; state: WatchState }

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
  if (!s || !Number.isFinite(s.position) || !Number.isFinite(s.at) || !Number.isInteger(s.rev) || !RATES.includes(s.rate)) return false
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

  constructor(conn: RoomConnection | null) {
    this.conn = conn
    if (!conn) return
    this.offs.push(
      conn.onRelay('watch', (data, from) => this.receive(data as Packet, from)),
      conn.on('welcome', () => this.conn!.relay('watch', { k: 'ask' } satisfies Packet)),
    )
    conn.relay('watch', { k: 'ask' } satisfies Packet)
  }
  now() { return this.conn?.now() ?? Date.now() }
  /** 房主始终可以控制；其他人看「大家都能控制」开关。 */
  get canControl() { return !this.conn || this.conn.isHost || this.state.open }
  update(patch: Partial<Omit<WatchState, 'rev' | 'at'>>) {
    if (!this.canControl) return
    this.state = { ...this.state, ...patch, rev: this.state.rev + 1, at: this.now() }
    this.conn?.relay('watch', { k: 'state', state: this.state } satisfies Packet)
    this.onChange(this.state, null)
  }
  private receive(packet: Packet, from: string) {
    if (packet?.k === 'ask') {
      // 平时由房主回答；房主自己刷新后手里是空的，要靠其他人还给他
      if (this.state.rev > 0 && (this.conn!.isHost || from === this.conn!.room.info?.host)) this.conn!.relay('watch', { k: 'state', state: this.state } satisfies Packet, from)
      return
    }
    if (packet?.k !== 'state' || !valid(packet.state)) return
    const host = this.conn!.room.info?.host
    if (from !== host && !this.state.open) return
    // 两个人同时操作时以房主为准，否则取较新的一次
    if (packet.state.rev < this.state.rev || (packet.state.rev === this.state.rev && from !== host)) return
    this.state = packet.state
    this.onChange(this.state, from)
  }
  dispose() { this.offs.forEach((off) => off()) }
}
