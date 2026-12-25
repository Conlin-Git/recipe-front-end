/**
 * 找回没打完的那一桌：在房间里隔几秒在本机记一笔，刷新、误关以后在别的页面也能一下回去。
 * 等待室也记：房主常常关掉网页去发邀请链接，再打开网站时要有路回去。
 *
 * 另一个窗口还开着那一桌时不提示，否则点过去会把那边顶下线：看记录是不是刚刚还在更新。
 */
import { shallowRef } from 'vue'
import type { Router } from 'vue-router'
import { previewRoom } from '../../api/rooms'
import { ApiError } from '../../api/request'
import { useAuthStore } from '../../stores/auth'
import { userIdOf } from '../../utils/jwt'
import { isRecord, readBox, writeBox } from '../../utils/localBox'
import { gameById, type RoomKind } from '../catalog'
import { awayTable } from './away'
import type { RoomConnection } from './connection'

export interface LostTable { path: string; kind: RoomKind; name: string; online: boolean; /** 刷新之前人在语音里 */ voice: boolean; /** 单机：走到第几手 */ steps: number; code: string; /** 还没开局：没人在的话，到这个时刻房间就关了。别的情况是 0 */ until: number }
/** 刷新、关掉页面以后没打完的那一桌：已经断开，回去要重新连上 */
export const lostTable = shallowRef<LostTable | null>(null)

const KEY = 'fz_table', BEAT_MS = 5000, LIVE_MS = 12_000
/** 单机的只提最近这一阵的：几天前没打完的，开局页上能接着玩，不到处跟着 */
const SOLO_MS = 2 * 3600_000
/** 房间最多开六小时，更早的一定没了 */
const ROOM_MS = 6 * 3600_000
/** 等待室里没有人在，服务端过这么久就关掉（hub.py 的 GRACE_SECONDS.waiting） */
const WAIT_MS = 10 * 60_000
interface Mark { code: string; kind: RoomKind; who: string; voice: boolean; at: number; /** 页面还开着 */ open: boolean }
export const owner = () => String(userIdOf(useAuthStore().token) ?? 'guest')
const read = () => readBox<Mark | null>(KEY, (v) => (isRecord(v) && typeof v.code === 'string' && typeof v.kind === 'string' && !!gameById(v.kind) && typeof v.at === 'number' ? (v as unknown as Mark) : null))
export function forget(code?: string) { if (code && read()?.code !== code) return; try { localStorage.removeItem(KEY) } catch { /* 本来也没记下 */ } }

/** 在等待室里、坐在桌上打着的时候一直记着；打完、离开、被请出去就擦掉。quitting：是自己点的离开，不是去了别的页面 */
export function keepTrack(conn: RoomConnection, inVoice: () => boolean, quitting: () => boolean) {
  /** 打完的是第几局：结果先到、房间状态晚一步，中间不能又记回去 */
  let done = -1
  const mark = (open = true) => {
    const info = conn.room.info
    if (!info || conn.status.fatal) return
    const playing = info.status === 'playing' && info.round !== done && conn.mySeat !== null
    const waiting = info.status === 'waiting' && (conn.mySeat !== null || conn.isHost)
    if (playing || waiting) writeBox(KEY, { code: conn.code, kind: info.kind, who: owner(), voice: inVoice(), at: Date.now(), open } satisfies Mark)
    else forget(conn.code)
  }
  const off = conn.on('room', () => mark()), offWelcome = conn.on('welcome', () => mark()), offState = conn.on('state', (m) => { if (m.result) { done = conn.room.info?.round ?? -1; forget(conn.code) } }), offKicked = conn.on('kicked', () => forget(conn.code))
  const beat = setInterval(() => { if (!conn.status.fatal) mark() }, BEAT_MS)
  const bye = () => mark(false), back = () => mark()
  addEventListener('pagehide', bye)
  addEventListener('pageshow', back)
  return () => {
    off(); offWelcome(); offState(); offKicked(); clearInterval(beat); removeEventListener('pagehide', bye); removeEventListener('pageshow', back)
    // 没点「离开房间」，只是从等待室去了别的页面：和关掉网页一样，位子还留着
    if (conn.room.info?.status === 'waiting' && !conn.status.fatal && !quitting()) mark(false); else forget(conn.code)
  }
}
/** 刚刷新过、之前人在语音里：进房后提一句，点一下就接上 */
export function voiceWasOn(code: string) { const m = read(); return m?.code === code && m.voice && Date.now() - m.at < 5 * 60_000 }

/** 打开网站时看一眼有没有没打完的。人已经在那一桌、或者正坐在别的桌上就不提 */
export async function lookBack(router: Router) {
  const busy = () => !!awayTable.value || !!lostTable.value || router.currentRoute.value.name === 'game'
  if (busy()) return
  const m = read(), me = owner(), age = m ? Date.now() - m.at : Infinity
  if (m && (age > ROOM_MS || age < 0)) forget()
  else if (m && m.who === me && (me !== 'guest' || hasGuest(m.code))) {
    if (m.open && age < LIVE_MS) {
      // 可能是另一个窗口还开着，也可能是浏览器没来得及说再见：过一会儿看它还动不动
      await new Promise((r) => setTimeout(r, LIVE_MS - age + 500))
      if (read()?.at !== m.at) return
    }
    if (busy()) return
    try {
      const room = await previewRoom(m.code)
      if (busy()) return
      if (room.status !== 'finished') { lostTable.value = { path: `/games/${m.kind}?room=${m.code}`, kind: m.kind, name: gameById(m.kind)!.name, online: true, voice: m.voice, steps: 0, code: m.code, until: room.status === 'waiting' ? m.at + WAIT_MS : 0 }; return }
      forget(m.code)
    } catch (e) { if (e instanceof ApiError && e.status === 404) forget(m.code) }
  }
  if (busy()) return
  const { latestSolo } = await import('./saves'), save = latestSolo(me), meta = save && gameById(save.kind)
  if (save && meta && !busy() && Date.now() - save.at < SOLO_MS) lostTable.value = { path: `/games/${save.kind}`, kind: save.kind, name: meta.name, online: false, voice: false, steps: save.replay.log.length, code: '', until: 0 }
}
/** 小牌一直没点：看看那间等待室还在不在。关了就收掉小牌，不让人点进一张散了的桌子；朋友已经开局的，换成对局的说法 */
export async function checkLost() {
  const table = lostTable.value
  if (!table?.until) return
  const status = await previewRoom(table.code).then((room) => room.status, (e) => (e instanceof ApiError && e.status === 404 ? 'finished' : 'waiting')) // 断网时先留着，下次再问
  if (status === 'waiting' || lostTable.value !== table) return
  if (status === 'playing') { lostTable.value = { ...table, until: 0 }; return }
  forget(table.code)
  lostTable.value = null
}
const hasGuest = (code: string) => { try { return !!localStorage.getItem(`afu_guest_${code}`) } catch { return false } }
