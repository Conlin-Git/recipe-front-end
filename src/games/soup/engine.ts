/** 海龟汤：汤底只在服务端，判定由 AI 主持完成；引擎只负责把问答同步给全桌。 */
import type { GameEngine, Seat } from '../core/types'

export type SoupVerdict = 'yes' | 'no' | 'both' | 'irrelevant' | 'close' | 'solved' | 'invalid'
export interface SoupPuzzle { id: string; title: string; surface: string; level: string }
export interface SoupLine { seat: Seat; question: string; guess: boolean; verdict: SoupVerdict; label: string; note: string; refunded?: boolean }
export interface SoupState {
  judge?: number
  menu?: SoupPuzzle[]
  seats: number
  budget?: { left: number; finalUsed: boolean; refunds: string[] | null }
  phase: 'pick' | 'ask' | 'over'
  puzzle: SoupPuzzle | null
  lines: SoupLine[]
  /** 最近 200 条之外的历史条数，按座位累计。旧房间、短局可省略。 */
  dropped?: number[]
  /** 同意看汤底的人 */
  giveup: Seat[]
  /** 有人想看汤底时已经不在桌上的人：不用等他们点头。以前开的房间没有这一项 */
  gone?: Seat[]
  answer: string | null
  winner: Seat | null
}
export type SoupAction =
  | { type: 'pick'; puzzle: SoupPuzzle }
  | { type: 'line'; line: Omit<SoupLine, 'seat'>; answer?: string }
  /** 点一下同意，再点一下反悔 */
  | { type: 'giveup' }
  /** 同意看汤底的人报一声谁已经不在桌上 */
  | { type: 'gone'; seats: Seat[] }
  | { type: 'reveal'; answer: string }

const VERDICTS: SoupVerdict[] = ['yes', 'no', 'both', 'irrelevant', 'close', 'solved', 'invalid']
const str = (v: unknown, max: number) => typeof v === 'string' && v.length > 0 && v.length <= max
/** 只统计留在桌上的人。旧局面可能仍保留已经离席的同意票。 */
export const voters = (s: SoupState) => s.giveup.filter((seat) => !s.gone?.includes(seat))
export const needed = (s: SoupState) => Math.floor((s.seats - (s.gone?.length ?? 0)) / 2) + 1
export const lineCount = (s: SoupState) => s.lines.length + (s.dropped?.reduce((sum, n) => sum + n, 0) ?? 0)

function budgetFor(options: { extVersion?: number; xQuestions?: number; xRefund?: boolean }) {
  if (options.extVersion !== 1 || (options.xQuestions !== 12 && options.xQuestions !== 20)) return {}
  return { budget: { left: options.xQuestions, finalUsed: false, refunds: options.xRefund === true ? [] as string[] : null } }
}

export const engine: GameEngine<SoupState, SoupAction, object> = {
  defaultOptions: {},
  init: (players, _seed, options) => ({ ...budgetFor(options), seats: players.length, phase: 'pick', puzzle: null, lines: [], giveup: [], gone: [], answer: null, winner: null }),
  active: () => [],
  validate(s, seat, a) {
    if (a?.type === 'pick') return s.phase !== 'pick' ? '已经端上一碗汤了' : str(a.puzzle?.id, 40) && str(a.puzzle.title, 20) && str(a.puzzle.surface, 400) && str(a.puzzle.level, 8) ? null : '这碗汤不完整'
    if (s.phase !== 'ask') return '现在不能提问'
    if (a?.type === 'line' && s.budget) {
      if (s.budget.finalUsed) return '最后推理已用完，可以投票看汤底'
      if (!s.budget.left && !a.line?.guess) return '问签用完了，仅能提交最后推理'
      if (typeof a.line?.guess !== 'boolean' || typeof a.line.question !== 'string' || a.line.question.trim().length < 2) return '提问格式不正确'
    }
    if (a?.type === 'line') return str(a.line?.question, 300) && VERDICTS.includes(a.line.verdict) && str(a.line.label, 20) && typeof a.line.note === 'string' && a.line.note.length <= 80 && (a.line.verdict !== 'solved' || str(a.answer, 1000)) ? null : '提问格式不正确'
    if (a?.type === 'giveup') return null
    if (a?.type === 'gone') {
      if (!s.giveup.includes(seat)) return '先点「看汤底」'
      return Array.isArray(a.seats) && a.seats.length <= s.seats && a.seats.every((x, i, all) => Number.isInteger(x) && x >= 0 && x < s.seats && all.indexOf(x) === i) ? null : '座位不对'
    }
    if (a?.type === 'reveal') return voters(s).length < needed(s) ? '还需要更多人同意' : str(a.answer, 1000) ? null : '汤底没有取到'
    return '无法识别的操作'
  },
  reduce(s, seat, a) {
    if (a.type === 'pick') return { state: { ...s, ...(s.menu ? { menu: [] } : {}), phase: 'ask', puzzle: { id: a.puzzle.id, title: a.puzzle.title, surface: a.puzzle.surface, level: a.puzzle.level } }, events: [{ type: 'serve' }] }
    if (a.type === 'line') {
      const { question, guess, verdict, label, note } = a.line
      const line: SoupLine = { seat, question, guess: !!guess, verdict, label, note }
      const lines = [...s.lines, line]
      const state = { ...s, lines }
      if (s.budget && verdict !== 'invalid') {
        const { left, refunds } = s.budget
        const key = question.trim()
        const refund = !guess && verdict === 'irrelevant' && refunds && refunds.length < 2 && !refunds.includes(key)
        if (refund) line.refunded = true
        state.budget = { left: left ? left - (refund ? 0 : 1) : 0, finalUsed: left === 0, refunds: refund ? [...refunds, key] : refunds }
      }
      if (lines.length > 200) {
        const first = lines.shift()!.seat
        const dropped = s.dropped?.slice() ?? Array<number>(s.seats).fill(0)
        dropped[first] = (dropped[first] ?? 0) + 1
        state.dropped = dropped
      }
      const solved = verdict === 'solved'
      return { state: { ...state, ...(solved ? { phase: 'over' as const, winner: seat, answer: a.answer! } : {}) }, events: [{ type: 'line', verdict, seat }] }
    }
    if (a.type === 'giveup') {
      // 玩家刚重连就主动投票时，广播的离席名单可能还没更新。
      const yes = voters(s)
      const giveup = yes.includes(seat) ? yes.filter((x) => x !== seat) : [...yes, seat]
      const gone = s.gone?.filter((x) => x !== seat) ?? []
      return { state: { ...s, giveup, gone }, events: [{ type: 'giveup' }] }
    }
    if (a.type === 'gone') {
      const gone = [...a.seats].sort((x, y) => x - y)
      return { state: { ...s, gone, giveup: voters(s).filter((x) => !gone.includes(x)) }, events: [] }
    }
    return { state: { ...s, phase: 'over', answer: a.answer }, events: [{ type: 'reveal' }] }
  },
  result: (s) => (s.phase !== 'over' ? null : { winners: s.winner === null ? [] : [s.winner], reason: s.winner === null ? '大家一起看了汤底' : `问了 ${lineCount(s)} 次，猜中了真相` }),
  score: (s, seat) => (s.dropped?.[seat] ?? 0) + s.lines.filter((l) => l.seat === seat).length,
  ai: () => ({ type: 'giveup' }),
}
