import { shallowReactive } from 'vue'
import type { RoomConnection } from '../core/connection'

// 与 RoomHub 保持一致。先在本机拦住连点，服务端再处理同时摇铃和旧客户端。
const PERSON_MS = 30_000, TABLE_MS = 10_000

// 点击和摇一摇共用一秒的本机反馈间隔。首页的点击不占用入桌后的第一次提醒。
const local = {}, taps = new WeakMap<object, number>()
export function allowBellTap(table: TableBell | null | undefined, now: number) {
  const scope = table ?? local
  if (now - (taps.get(scope) ?? -Infinity) < 1000) return false
  taps.set(scope, now)
  return true
}

/** 每桌一份，跟着互动面板跨局、重连和暂离。屏蔽只影响自己接收的桌铃。 */
export function createTableBell(conn: RoomConnection, blocked: ReadonlySet<string>) {
  let sent = -Infinity, heard = -Infinity
  const ready = () => conn.status.phase === 'open' && !conn.status.fatal && conn.room.info?.code === conn.code
  const bell = shallowReactive({
    muted: false,
    toggle() {
      bell.muted = !bell.muted
      return bell.muted ? '已屏蔽本桌铃声和提示，仅对你生效' : '已恢复本桌铃声和提示'
    },
    send(now: number) {
      if (!ready()) return '正在重新连接，铃声没有传出去'
      if (conn.room.info?.gagged?.includes(conn.room.you)) return '禁言期间只能自己摇铃'
      const wait = Math.max(sent + PERSON_MS, heard + TABLE_MS) - now
      if (wait > 0) return `等 ${Math.ceil(wait / 1000)} 秒再提醒同桌`
      if (!conn.send({ t: 'relay', ch: 'bell' })) return '正在重新连接，铃声没有传出去'
      sent = now
      return `本桌摇铃 · ${PERSON_MS / 1000} 秒后可再提醒`
    },
    accepts(from: string): boolean {
      const room = conn.room.info
      if (!ready() || !room || bell.muted || !from || from === conn.room.you || blocked.has(from)) return false
      return room.seats.some((p) => p.kind === 'human' && p.id === from && p.connected)
        || room.spectators.some((p) => p.id === from)
    },
    receive(from: string, now: number): boolean {
      if (!bell.accepts(from) || now - Math.max(sent, heard) < TABLE_MS) return false
      heard = now
      return true
    },
  })
  return bell
}

export type TableBell = ReturnType<typeof createTableBell>
