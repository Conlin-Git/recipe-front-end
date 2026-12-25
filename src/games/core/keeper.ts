/**
 * 牌桌保管处：房间连接、对局、语音、互动都放在这里，不跟着页面走。
 *
 * 平时和从前一样，离开对局页就全部收掉；选了「暂时离开」才留着：换到哪一页人都还坐在桌上，语音不断，
 * 是房主的话也接着替大家算牌。单机的整桌停住等人。同一时间只留一桌。
 */
import { shallowReactive, type Component } from 'vue'
import type { Router } from 'vue-router'
import { knockRelay } from '../../components/desk/deskLife'
import { toast } from '../../composables/useToast'
import { play, vibrate } from '../../design-system/sound'
import type { GameMeta, RoomKind } from '../catalog'
import type { SocialRoom } from '../social/social'
import type { TableActs } from '../social/tableActs'
import { awayTable, type AwayWhy } from './away'
import { keepTrack } from './comeback'
import type { ChatEntry, RoomConnection } from './connection'
import { lendMic } from './micLoan'
import { Presence } from './presence'
import type { GameModule, RoomModule } from './registry'
import { isCustom } from './registry'
import { dropSolo, type SoloSetup } from './saves'
import { LocalSession, OnlineSession } from './session'
import type { VoiceRoom } from './voice'

/** 回到桌上时说的几句：离开了多久、走了几手、谁加了几分、AI 替了几手 */
export interface Recap { ms: number; moves: number; covers: number; gains: Array<{ name: string; by: number; me: boolean }> }
type Intent = { kind: 'away'; why: AwayWhy } | { kind: 'quit' }

export const desk = shallowReactive({
  module: null as RoomModule | null,
  view: null as Component | null,
  conn: null as RoomConnection | null,
  session: null as LocalSession | OnlineSession | null,
  /** 语音跟着房间走，不跟着界面走：等待室、对局、再来一局、暂时离开之间不会断 */
  voice: null as VoiceRoom | null,
  /** 道具、表情、话术，敲桌子、纸飞机、碰杯：同样跟着房间走 */
  social: null as SocialRoom | null,
  acts: null as TableActs | null,
  presence: null as Presence | null,
  customSolo: false,
  /** 单机坐下的是哪一款，不玩了要清掉它的存档 */
  soloKind: null as RoomKind | null,
  starting: false,
  /** 从结算直接又开了一局，新局面还在路上 */
  redealing: false,
  /** 上一次见到的座位数和房规，再开一桌时照旧 */
  lastTable: null as { size: number; options: Record<string, unknown> } | null,
  lastSolo: null as SoloSetup | null,
  /** 离开面板里选好了，等页面真的换走时照办；没走成就清掉 */
  intent: null as Intent | null,
  /** 这桌别再问，直接算暂时离开 */
  noAsk: false,
  recap: null as Recap | null,
  /** 桌还留着，又想进别的桌：先问一句。这里记着想去的地址 */
  wanted: '',
  /** 从小牌回桌时顺手把断掉的语音接上 */
  rejoin: false,
})
/** 离开这段时间里桌上发生的事，小牌和回桌小结用 */
export const trip = shallowReactive({ moves: 0, covers: 0, unread: 0, line: null as ChatEntry | null, nudge: null as { name: string; key: number } | null })

let offs: Array<() => void> = []
let tripOffs: Array<() => void> = []
let base: Record<number, number> = {}, baseRound = 0

/** 每个座位现在几分；没有分数、分数不是数的游戏为空 */
function scores(): Record<number, number> {
  const { module, session } = desk
  if (!module || isCustom(module) || !session?.state || !(module as GameModule).engine.score) return {}
  const { score } = (module as GameModule).engine, state = session.state
  return Object.fromEntries(session.players.map((p) => [p.seat, Number(score!(state, p.seat))]).filter(([, n]) => Number.isFinite(n)))
}

const NUDGE = 'nudge', NUDGE_MS = 8000
const nudged = new Map<string, number>()
/** 喊他一声。同一个人几秒内只喊一次，返回 false 就是还在歇 */
export function nudge(id: string): boolean {
  const now = performance.now()
  if (now - (nudged.get(id) ?? -Infinity) < NUDGE_MS || !desk.conn?.relay(NUDGE, 1, id)) return false
  nudged.set(id, now)
  return true
}

/** 连上一个房间以后要一直照看的几件事 */
export function attend(conn: RoomConnection, session: OnlineSession | null) {
  const presence = (desk.presence = new Presence(conn, session))
  presence.onGiveUp = () => { leaveAway(); toast.error('一直没回来，这桌已经替你离开了', { duration: 6000 }) }
  const heard = new Map<string, number>()
  offs.push(
    () => presence.dispose(),
    keepTrack(conn, () => desk.voice?.state.phase === 'on', () => desk.intent?.kind === 'quit'),
    conn.onRelay(NUDGE, (_data, from, name) => {
      const now = performance.now(), id = String(from)
      // 别人发来的一律当外来数据：屏蔽了的不听，喊得太密的不理
      if (desk.social?.muted.has(id) || now - (heard.get(id) ?? -Infinity) < NUDGE_MS / 2) return
      heard.set(id, now)
      const who = String(name || '有人').slice(0, 12)
      play('bell')
      vibrate([30, 60, 30])
      if (awayTable.value) trip.nudge = { name: who, key: now }; else toast.success(`${who}喊了你一声`, { silent: true })
    }),
  )
}

export function endSocial() { knockRelay.value = null; desk.acts?.dispose(); desk.acts = null; desk.social?.dispose(); desk.social = null }
export function hangUp() { desk.voice?.dispose(); desk.voice = null; lendMic.value = null }
/** 换一条连接之前：挂在旧连接上的都撤掉 */
export function unattend() { offs.forEach((off) => off()); offs = []; desk.presence = null }

/** 收桌：和从前离开对局页时一样，全部断开 */
export function clearDesk() {
  endTrip()
  if (desk.intent?.kind === 'quit') { if (desk.conn) desk.conn.send({ t: 'leave' }); else if (desk.soloKind) dropSolo(desk.soloKind) }
  hangUp()
  endSocial()
  unattend()
  desk.session?.dispose()
  desk.conn?.dispose()
  Object.assign(desk, { conn: null, session: null, customSolo: false, soloKind: null, starting: false, redealing: false, intent: null, noAsk: false, recap: null, wanted: '' })
}

function endTrip() { tripOffs.forEach((off) => off()); tripOffs = []; awayTable.value = null; desk.wanted = '' }

/** 暂时离开：页面收掉，桌子留着 */
export function park(router: Router, path: string, meta: GameMeta, why: AwayWhy) {
  const { conn, session, presence } = desk
  desk.intent = null
  desk.recap = null
  Object.assign(trip, { moves: 0, covers: 0, unread: 0, line: null, nudge: null })
  base = scores()
  baseRound = conn?.room.info?.round ?? 0
  // 不在桌前敲桌子，不该传到桌上
  knockRelay.value = null
  const kind = meta.id, code = conn?.code ?? ''
  if (session instanceof LocalSession) session.pause()
  if (conn) {
    let mine = !!session?.isMyTurn
    tripOffs.push(
      conn.on('state', () => { trip.moves++; if (mine && presence?.state.covered) trip.covers++; mine = !!session?.isMyTurn }),
      conn.on('chat', ({ entry }) => { if (entry.from !== conn.room.you && !desk.social?.muted.has(entry.from)) { trip.unread++; trip.line = entry } }),
      // 被请出去、在别的窗口打开了这一桌：收掉，说一声为什么
      ...['kicked', 'replaced', 'fatal'].map((t) => conn.on(t, () => { const message = conn.status.error; clearDesk(); if (message) toast.error(message, { duration: 5000 }) })),
    )
  }
  tripOffs.push(router.beforeEach((to) => {
    if (to.name !== 'game') return
    const room = String(to.query.room ?? '').toUpperCase()
    if (to.params.kind === kind && room === code) return
    // 从大厅、首页点的同一款，没写房间码；在大厅手输这一桌的房间码，那里不知道是哪款游戏：都是想回来
    if (room ? room === code : to.params.kind === kind) return path
    desk.wanted = to.fullPath
    return false
  }))
  awayTable.value = { path, kind, name: meta.name, online: !!conn, at: Date.now() }
  presence?.leave(why)
}
/** 回到这一页：是留着的那一桌就接着打，返回 true */
export function takeBack(kind: string, code: string): boolean {
  const kept = awayTable.value, { session, presence } = desk
  if (!kept || kept.kind !== kind || (desk.conn?.code ?? '') !== code) return false
  const now = scores()
  const info = desk.conn?.room.info
  // 已经回到等待室就没什么好说的；换了一局，分数是重新算的，比不出加了多少
  if (kept.online && trip.moves && session && info?.status !== 'waiting') {
    desk.recap = {
      ms: Date.now() - kept.at, moves: trip.moves, covers: trip.covers,
      gains: info?.round !== baseRound ? [] : session.players.map((p) => ({ name: p.name, by: (now[p.seat] ?? 0) - (base[p.seat] ?? 0), me: p.seat === session.mySeat })).filter((g) => g.by !== 0),
    }
  }
  endTrip()
  presence?.back()
  if (session instanceof LocalSession) session.resume()
  return true
}
/** 人不在桌上，决定不回去了：座位交给 AI，语音挂断 */
export function leaveAway() {
  const kept = awayTable.value
  if (!kept) return
  desk.intent = { kind: 'quit' }
  clearDesk()
}
