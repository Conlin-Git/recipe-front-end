/** 上次坐下来玩的是哪一款：首页「开桌」磁贴拿它的封面当画面。只记在本机，换个人登录就不算数。 */
import { gameById, type RoomKind } from '../games/catalog'
import { useAuthStore } from '../stores/auth'
import { userIdOf } from './jwt'
import { isRecord, readBox, writeBox } from './localBox'

const KEY = 'fz_last_game'
const owner = () => String(userIdOf(useAuthStore().token) ?? 'guest')
export const lastGame = () => readBox<RoomKind | null>(KEY, (v) => (isRecord(v) && v.who === owner() && typeof v.kind === 'string' && gameById(v.kind) ? (v.kind as RoomKind) : null))
export const playedGame = (kind: RoomKind) => writeBox(KEY, { who: owner(), kind })
