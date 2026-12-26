/** 打字竞速：同一段文字，倒计时后各打各的，时间到比正确字数。实时进度走临时通道，不进状态。 */
import type { GameEngine, Seat } from '../core/types'
import { buildText, speedOf, unitOf, type TypingMode } from './texts'

export interface TypingOptions { mode: TypingMode; seconds: number }
export interface TypingScore { correct: number; keys: number; wrong: number; speed: number }
export interface TypingState { options: TypingOptions; seed: number; startAt: number; endAt: number; done: Array<TypingScore | null> }
export type TypingAction = { type: 'finish'; correct: number; keys: number; wrong: number }

const COUNTDOWN = 4_500
const GRACE = 2_500
const count = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 3000
export const accuracy = (s: { keys: number; wrong: number }) => (s.keys ? Math.round(((s.keys - s.wrong) / s.keys) * 100) : 0)
const pending = (s: TypingState): Seat[] => s.done.flatMap((d, i) => (d ? [] : [i]))

export const engine: GameEngine<TypingState, TypingAction, TypingOptions> = {
  defaultOptions: { mode: 'poem', seconds: 60 },
  init(players, seed, o, now) {
    const options: TypingOptions = { mode: o.mode === 'code' ? 'code' : 'poem', seconds: Math.min(120, Math.max(30, Number(o.seconds) || 60)) }
    return { options, seed, startAt: now + COUNTDOWN, endAt: now + COUNTDOWN + options.seconds * 1000, done: players.map(() => null) }
  },
  active: pending,
  validate(s, seat, a, ctx) {
    if (a?.type !== 'finish' || !count(a.correct) || !count(a.keys) || !count(a.wrong) || a.wrong > a.keys) return '成绩格式不正确'
    if (s.done[seat]) return '已经交卷了'
    if (ctx.now < s.endAt - 400) return '时间还没到'
    // 中文输入法一次可以上屏多个字，所以按键数不小于正确字数即可；速度设一个人类上限
    if ((a.keys === 0 && a.correct > 0) || a.correct > a.keys + (s.options.mode === 'code' ? 200 : 0) || a.correct > buildText(s.options.mode, s.seed).length) return '成绩格式不正确'
    return speedOf(s.options.mode, a.correct, s.options.seconds * 1000) > 260 ? '这个速度不太像人类' : null
  },
  reduce(s, seat, a) {
    const score: TypingScore = { correct: a.correct, keys: a.keys, wrong: a.wrong, speed: speedOf(s.options.mode, a.correct, s.options.seconds * 1000) }
    return { state: { ...s, done: s.done.map((d, i) => (i === seat ? score : d)) }, events: [{ type: 'finish', seat }] }
  },
  result(s) {
    if (pending(s).length) return null
    const done = s.done as TypingScore[]
    const best = Math.max(...done.map((d) => d.correct))
    return { winners: done.flatMap((d, i) => (d.correct === best ? [i] : [])), scores: done.map((d) => d.speed), reason: done.map((d) => `${d.speed} ${unitOf(s.options.mode)}，准确率 ${accuracy(d)}%`).join('；') }
  },
  score: (s, seat) => (s.done[seat] ? s.done[seat]!.speed : '…'),
  // 掉线的人到点按 0 分交卷，不会卡住对手
  deadline: (s) => (pending(s).length ? { at: s.endAt + GRACE, seat: pending(s)[0]!, action: { type: 'finish', correct: 0, keys: 0, wrong: 0 } } : null),
  ai: () => ({ type: 'finish', correct: 0, keys: 0, wrong: 0 }),
}
