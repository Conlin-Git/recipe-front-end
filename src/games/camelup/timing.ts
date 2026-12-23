/** 演出节奏：界面按它播放，AI 按它留出手间隔，人多时不会越积越多。单位毫秒。 */
import type { CamelState } from './rules'

export const SHAKE = 420
export const POP = 420
export const DROP = 260
/** 骆驼跳一格 */
export const STEP = 150
/** 结算时逐张翻票：张数多时每张更快，总时长封顶 */
export const flipPace = (cards: number) => Math.min(260, 2000 / Math.max(1, cards))
export const SETTLE_IN = 420
export const SETTLE_HOLD = 1300

const ROLL = SHAKE + POP + DROP + STEP * 3
const settleTime = (cards: number) => SETTLE_IN + cards * flipPace(cards) + SETTLE_HOLD
/** AI 出手前的等待：上一步是摇骰子或赛段结算时，等演出放得差不多了再走 */
export const aiDelay = (s: CamelState) => (s.fresh === 'leg' ? ROLL + settleTime(s.last?.items.length ?? 0) : s.fresh === 'roll' ? ROLL - 200 : 700)
/** 终局：最后一颗骰子、赛段结算、两堆终局押注都放完再弹结果 */
export const OUTRO = ROLL + settleTime(8) * 2 + 400
