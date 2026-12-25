/** 牌桌上的时钟：界面算倒计时一律用它。联机对齐服务端；单机那张桌的钟能停、能往回拨，和引擎、到点代走看的是同一个。 */
import type { RoomConnection } from './connection'
import type { GameSession } from './types'

export const tableNow = (session: Pick<GameSession, 'lag'>, conn: Pick<RoomConnection, 'now'> | null) => (conn?.now() ?? Date.now()) - (session.lag ?? 0)
