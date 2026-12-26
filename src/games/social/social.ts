/** 房间互动总线：发道具、动态表情、快捷语音，收全房间的互动。挂在房间连接上，等待室、对局、放映室共用。 */
import { reactive, shallowReactive, type InjectionKey, type ShallowRef } from 'vue'
import type { ChatEntry, RoomConnection } from '../core/connection'
import { createTableBell, type TableBell } from './dinnerBell'
import { phraseText, type PackId, type PhraseId } from './phrases'

export type InteractKind = 'prop' | 'emote' | 'phrase'
/** 悬浮坞的标签页：多一页纸飞机，它不走这条互动总线，见 tableActs.ts */
export type DockTab = InteractKind | 'plane'
export interface Interaction { key: string; kind: InteractKind; id: string; from: string; name: string; to: string | null; combo: number; pack: string }
export interface Person { id: string; name: string; avatar: string | null; ai: boolean; watching: boolean }

/** 与服务端一致：平均 1.2 秒一次，允许连点两下；先在本地拦住，不让人看到一串「歇一下」 */
const EVERY = 1200, BURST = 2, SAME_PHRASE = 2500

export class SocialRoom {
  readonly state = shallowReactive({ open: false, target: null as string | null, tab: 'prop' as DockTab, resting: false, ring: null as { id: string; box: DOMRect } | null, managing: null as string | null })
  /** 我不想看到谁的互动：只影响自己，不通知对方 */
  readonly muted = reactive(new Set<string>())
  readonly bell: TableBell
  /** 屏蔽时连他的语音一起不听；由房间页接到语音上 */
  onMute: (id: string, on: boolean) => void = () => {}
  private readonly conn: RoomConnection
  private readonly listeners = new Set<(e: Interaction) => void>()
  private readonly offs: Array<() => void>
  private tokens = BURST
  private stamp = 0
  private said = { id: '', at: -Infinity }
  private restTimer: ReturnType<typeof setTimeout> | undefined
  /** 话术只在本机记了文字，服务端没有；重连会整表换掉聊天记录，要自己补回去 */
  private spoken: ChatEntry[] = []

  constructor(conn: RoomConnection) {
    this.conn = conn
    this.bell = createTableBell(conn, this.muted)
    this.offs = [conn.on('interact', (m) => {
      const e = m as unknown as Interaction
      // 快捷语音同时记一条文字，听不到声音的人和放映室的弹幕也能看见
      const text = e.kind === 'phrase' ? phraseText(e.pack as PackId, e.id as PhraseId) : ''
      if (text && !this.muted.has(e.from)) this.log(e, text)
      this.emit(e)
    }), conn.on('chat', ({ entry }) => {
      // 聊天里单发的表情也在头像上演一遍；id 是表情字符，由舞台对应到动画
      if (entry.emote) this.emit({ key: entry.id, kind: 'emote', id: entry.text, from: entry.from, name: entry.name, to: null, combo: 1, pack: '' })
    }), conn.on('welcome', () => {
      if (this.spoken.length) conn.chat.splice(0, conn.chat.length, ...[...conn.chat, ...this.spoken].sort((a, b) => a.at - b.at).slice(-120))
    }), conn.on('chatcleared', () => { this.spoken = [] })]
  }
  private log(e: Interaction, text: string) {
    const info = this.conn.room.info, avatar = [...(info?.seats ?? []), ...(info?.spectators ?? [])].find((p) => p.id === e.from)?.avatar ?? null
    const entry: ChatEntry = { id: e.key, from: e.from, name: e.name, avatar, text, at: this.conn.now(), emote: false }
    this.spoken = [...this.spoken.slice(-39), entry]
    this.conn.chat.push(entry)
    if (this.conn.chat.length > 120) this.conn.chat.shift()
  }
  private emit(e: Interaction) { if (!this.muted.has(e.from)) for (const fn of [...this.listeners]) fn(e) }
  get me() { return this.conn.room.you }
  /** 房主在对局里可以从转盘打开管理弹窗；等待室和放映室本来就有自己的按钮 */
  get canManage() { return this.conn.isHost && this.conn.room.info?.status !== 'waiting' }
  /** 房间里除我以外的人：先入座的，后观战的 */
  get people(): Person[] {
    const info = this.conn.room.info
    if (!info) return []
    return [
      ...info.seats.filter((s) => s.kind !== 'empty').map((s) => ({ id: s.id, name: s.name, avatar: s.avatar, ai: s.kind === 'ai', watching: false })),
      ...info.spectators.map((s) => ({ ...s, ai: false, watching: true })),
    ].filter((p) => p.id !== this.me)
  }
  onEvent(fn: (e: Interaction) => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  send(kind: InteractKind, id: string, to: string | null = null, pack = ''): boolean {
    const now = performance.now()
    const tokens = this.stamp ? Math.min(BURST, this.tokens + (now - this.stamp) / EVERY) : BURST
    if (tokens < 1 || (kind === 'phrase' && this.said.id === id && now - this.said.at < SAME_PHRASE)) return false
    if (!this.conn.send({ t: 'interact', kind, id, ...(to ? { to } : {}), ...(pack ? { pack } : {}) })) return false
    this.tokens = tokens - 1
    this.stamp = now
    if (kind === 'phrase') this.said = { id, at: now }
    // 次数用完时让按钮短暂变灰，看得出来在冷却
    if (this.tokens < 1) {
      this.state.resting = true
      clearTimeout(this.restTimer)
      this.restTimer = setTimeout(() => { this.state.resting = false }, (1 - this.tokens) * EVERY + 40)
    }
    return true
  }
  /** 点别人的头像：围着他弹出转盘 */
  openRing(id: string, el: HTMLElement) { this.state.open = false; this.state.target = id; this.state.ring = { id, box: el.getBoundingClientRect() } }
  /** 转盘里点「更多」：打开完整面板，目标已经选好 */
  openFor(id: string) { this.state.ring = null; this.state.target = id; this.state.tab = 'prop'; this.state.open = true }
  toggleMute(id: string) { const on = !this.muted.delete(id); if (on) this.muted.add(id); this.onMute(id, on) }
  dispose() { this.offs.forEach((off) => off()); this.listeners.clear(); clearTimeout(this.restTimer) }
}
export const SOCIAL: InjectionKey<Readonly<ShallowRef<SocialRoom | null>>> = Symbol('social')
