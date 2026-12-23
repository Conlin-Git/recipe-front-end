/** 演出节奏，单位毫秒。界面按它播放，AI 和结算弹窗按它留时间。 */
import type { RailState } from './rules'

/** 占线路时相邻两节车厢弹入的间隔 */
export const CAR = 105
export const CLAIM_HOLD = 420
export const FLY = 380
export const FLOW = 1300
/** 终局逐张亮票：总时长固定，票越多每张越快 */
export const FINALE_IN = 500
export const FINALE_TICKETS = 5200
export const ticketPace = (count: number) => Math.min(850, FINALE_TICKETS / Math.max(1, count))
export const FINALE_TRAIL = 1500
export const FINALE_SUM = 700
/** 最后一步占线路 + 整段终局演出，放完再弹结算 */
export const OUTRO = CAR * 6 + CLAIM_HOLD + FINALE_IN + FINALE_TICKETS + FINALE_TRAIL + FINALE_SUM + 300
/** 开局大家同时挑车票，不用排队等；第二张牌接着摸，不拖沓 */
export const aiDelay = (s: RailState) => (s.phase === 'setup' ? 120 : s.phase === 'second' ? 480 : s.phase === 'tickets' ? 700 : 850)
