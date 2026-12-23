/** 结算演出的时间表：界面按它播放，AI 按它等待，免得钱还没发完下一轮已经开打。 */
import type { CasinoResult, LvState } from './rules'

/** 一座赌场的各段时长（毫秒，未加速时） */
export const STEP = { open: 320, clash: 760, pay: 480, back: 280, empty: 180 }
/** 六座赌场合计不超过这个时间，更长就整体加快 */
export const SETTLE_LIMIT = 7200
const casinoMs = (c: CasinoResult) => (c.dice.some((d) => d) ? STEP.open + (c.tied.length ? STEP.clash : 0) + c.pays.length * STEP.pay + (c.back.length ? STEP.back : 0) : STEP.empty)
const rawMs = (casinos: readonly CasinoResult[]) => casinos.reduce((total, c) => total + casinoMs(c), 0)
export const settlePace = (casinos: readonly CasinoResult[]) => Math.min(1, SETTLE_LIMIT / Math.max(1, rawMs(casinos)))
export const settleMs = (casinos: readonly CasinoResult[]) => Math.round(rawMs(casinos) * settlePace(casinos))
/** 新一轮刚发完钞票、还没人掷过骰子 */
export const fresh = (s: LvState) => s.phase === 'roll' && !!s.last && s.turn === s.first && s.casinos.every((c) => c.dice.every((d) => d === 0))
/** AI 出手前的等待：掷骰和押注都等上一段动画走完，新一轮开头再加上结算演出的时间 */
export const aiDelay = (s: LvState) => (fresh(s) ? settleMs(s.last!.casinos) + 1700 : s.phase === 'place' ? 1250 : 850)
