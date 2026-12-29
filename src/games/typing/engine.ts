/** 打字竞速：同一段文字，倒计时后各打各的，时间到比正确字数。实时展示走临时通道，裁判按分段输入记录复算成绩。 */
import type { GameEngine, Seat } from '../core/types'
import { blankReceipt, replayEdits, type Edit, type Receipt } from './proof'
import { buildText, speedOf, topSpeed, unitOf, type TypingMode } from './texts'

export interface TypingOptions { mode: TypingMode; seconds: number; extVersion?: number; xMistakeCost?: number; xBlindSec?: number }
export interface TypingScore { correct: number; keys: number; wrong: number; speed: number }
export interface TypingState { verified?: boolean; receipts?: Array<Receipt | null>; options: TypingOptions; seed: number; startAt: number; endAt: number; done: Array<TypingScore | null>; received?: boolean[] }
export type TypingAction = { type: 'finish' | 'batch'; correct: number; keys: number; wrong: number; offset?: number; edits?: Edit[] }
function checkBatch(s: TypingState, seat: number, a: TypingAction, now: number) {
  const prev = s.receipts?.[seat] ?? blankReceipt()
  if (!Array.isArray(a.edits) || a.offset !== prev.n || (a.type === 'batch' && !a.edits.length)) return null
  const elapsed = Math.min(s.endAt - s.startAt, now - s.startAt + 300)
  const r = replayEdits(buildText(s.options.mode, s.seed), prev, a.edits, elapsed)
  if (!r || r.correct !== a.correct || r.keys !== a.keys || r.wrong !== a.wrong) return null
  // 允许输入法整句上屏及短暂断线补交，限时外只接受倒计时内的记录。
  return r.keys - prev.keys > 128 || r.keys > 40 + Math.floor(elapsed * .03) ? null : r
}
function autoFinish(s: TypingState, seat: number): TypingAction {
  const r = s.receipts?.[seat] ?? blankReceipt()
  return { type: 'finish', correct: r.correct, keys: r.keys, wrong: r.wrong, offset: r.n, edits: [] }
}

const COUNTDOWN = 4_500
const GRACE = 2_500
const count = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 3000
export const accuracy = (s: { keys: number; wrong: number }) => (s.keys ? Math.round(((s.keys - s.wrong) / s.keys) * 100) : 0)
export const netScore = (s: TypingState, d: Pick<TypingScore, 'correct' | 'wrong'>) => Math.max(0, d.correct - d.wrong * (s.options.xMistakeCost ?? 0))
export const blindAt = (s: TypingState, now: number) => !!s.options.xBlindSec && now >= s.endAt - s.options.xBlindSec * 1000
const pending = (s: TypingState): Seat[] => s.done.flatMap((d, i) => (d || s.received?.[i] ? [] : [i]))

export const engine: GameEngine<TypingState, TypingAction, TypingOptions> = {
  defaultOptions: { mode: 'poem', seconds: 60 },
  init(players, seed, o, now) {
    const options: TypingOptions = { mode: o.mode === 'code' ? 'code' : 'poem', seconds: Math.min(120, Math.max(30, Number(o.seconds) || 60)) }
    if (o.extVersion === 1 && (o.xMistakeCost === 1 || o.xMistakeCost === 2)) options.xMistakeCost = o.xMistakeCost
    if (o.extVersion === 1 && (o.xBlindSec === 5 || o.xBlindSec === 10)) options.xBlindSec = o.xBlindSec
    return { options, seed, startAt: now + COUNTDOWN, endAt: now + COUNTDOWN + options.seconds * 1000, done: players.map(() => null) }
  },
  active: pending,
  validate(s, seat, a, ctx) {
    if ((a?.type !== 'finish' && a?.type !== 'batch') || !count(a.correct) || !count(a.keys) || !count(a.wrong) || a.wrong > a.keys) return '成绩格式不正确'
    if (!Number.isInteger(seat) || seat < 0 || seat >= s.done.length || s.done[seat]) return '已经交卷了'
    if (s.verified || a.type === 'batch' || a.edits !== undefined) {
      if (ctx.now < s.startAt || (ctx.now > s.endAt + GRACE && a.edits?.length)) return '不在答题时间内'
      if (!checkBatch(s, seat, a, ctx.now)) return '输入记录与题目不符，请恢复已确认的进度'
      if (speedOf(s.options.mode, a.correct, s.options.seconds * 1000) > topSpeed(s.options.mode)) return '超过计速上限'
      return a.type === 'finish' && ctx.now < s.endAt ? '时间还没到' : null
    }
    // 仅为历史复盘保留旧式结算，联机新局由裁判设置 verified。
    if (ctx.now < s.endAt - 400) return '时间还没到'
    // 中文输入法一次可以上屏多个字，所以按键数不小于正确字数即可；速度设一个人类上限
    if ((a.keys === 0 && a.correct > 0) || a.correct > a.keys + (s.options.mode === 'code' ? 200 : 0) || a.correct > buildText(s.options.mode, s.seed).length) return '成绩格式不正确'
    return speedOf(s.options.mode, a.correct, s.options.seconds * 1000) > topSpeed(s.options.mode) ? '这个速度不太像人类' : null
  },
  reduce(s, seat, a, ctx) {
    if (a.edits !== undefined) {
      const r = checkBatch(s, seat, a, ctx.now)!
      const receipts = s.done.map((_, i) => i === seat ? (a.type === 'finish' ? null : r) : s.receipts?.[i] ?? null)
      s = { ...s, verified: true, receipts }
      if (a.type === 'batch') return { state: s, events: [] }
    }
    const score: TypingScore = { correct: a.correct, keys: a.keys, wrong: a.wrong, speed: speedOf(s.options.mode, a.correct, s.options.seconds * 1000) }
    return { state: { ...s, done: s.done.map((d, i) => (i === seat ? score : d)) }, events: [{ type: 'finish', seat }] }
  },
  view(s, seat) {
    if (s.receipts) s = { ...s, receipts: s.receipts.map((r, i) => seat === i ? r : null) }
    if (!s.options.xBlindSec || s.done.every(Boolean)) return s
    return { ...s, received: s.done.map(Boolean), done: s.done.map((d, i) => i === seat ? d : null) }
  },
  result(s) {
    if (pending(s).length) return null
    const done = s.done as TypingScore[]
    const points = done.map(d => netScore(s, d))
    const best = Math.max(...points)
    return { winners: points.flatMap((n, i) => (n === best ? [i] : [])), scores: s.options.xMistakeCost ? points : done.map((d) => d.speed), reason: done.map((d, i) => (s.options.xMistakeCost ? '净分 ' + points[i] + '（错字扣 ' + d.wrong * s.options.xMistakeCost + '），' : '') + `${i + 1} 号正确 ${d.correct} 字，${d.speed} ${unitOf(s.options.mode)}，准确率 ${accuracy(d)}%`).join('；') }
  },
  score: (s, seat) => (s.done[seat] ? s.options.xMistakeCost ? netScore(s, s.done[seat]!) : s.done[seat]!.speed : s.received?.[seat] ? '已交' : '…'),
  // 超时按该席已确认的记录结算，未提交过的仍为零。
  deadline: (s) => (pending(s).length ? { at: s.endAt + GRACE, seat: pending(s)[0]!, action: autoFinish(s, pending(s)[0]!) } : null),
  ai: (s, seat) => autoFinish(s, seat),
}
