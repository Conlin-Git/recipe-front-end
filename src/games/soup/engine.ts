/** 海龟汤：汤底只在服务端，判定由 AI 主持完成；引擎只负责把问答同步给全桌。 */
import type { GameEngine, Seat } from '../core/types'

export type SoupVerdict = 'yes' | 'no' | 'both' | 'irrelevant' | 'close' | 'solved' | 'invalid'
export interface SoupPuzzle { id: string; title: string; surface: string; level: string }
export interface SoupLine { seat: Seat; question: string; guess: boolean; verdict: SoupVerdict; label: string; note: string }
export interface SoupState {
  seats: number
  phase: 'pick' | 'ask' | 'over'
  puzzle: SoupPuzzle | null
  lines: SoupLine[]
  /** 同意看汤底的人 */
  giveup: Seat[]
  answer: string | null
  winner: Seat | null
}
export type SoupAction =
  | { type: 'pick'; puzzle: SoupPuzzle }
  | { type: 'line'; line: Omit<SoupLine, 'seat'>; answer?: string }
  | { type: 'giveup' }
  | { type: 'reveal'; answer: string }

const VERDICTS: SoupVerdict[] = ['yes', 'no', 'both', 'irrelevant', 'close', 'solved', 'invalid']
const str = (v: unknown, max: number) => typeof v === 'string' && v.length > 0 && v.length <= max
/** 过半的人同意才揭晓；一个人玩时点一次即可 */
export const needed = (s: SoupState) => Math.floor(s.seats / 2) + 1

export const engine: GameEngine<SoupState, SoupAction, object> = {
  defaultOptions: {},
  init: (players) => ({ seats: players.length, phase: 'pick', puzzle: null, lines: [], giveup: [], answer: null, winner: null }),
  active: () => [],
  validate(s, _seat, a) {
    if (a?.type === 'pick') return s.phase !== 'pick' ? '已经端上一碗汤了' : str(a.puzzle?.id, 40) && str(a.puzzle.title, 20) && str(a.puzzle.surface, 400) && str(a.puzzle.level, 8) ? null : '这碗汤不完整'
    if (s.phase !== 'ask') return '现在不能提问'
    if (a?.type === 'line') return str(a.line?.question, 300) && VERDICTS.includes(a.line.verdict) && str(a.line.label, 20) && typeof a.line.note === 'string' && a.line.note.length <= 80 && (a.line.verdict !== 'solved' || str(a.answer, 1000)) ? null : '提问格式不正确'
    if (a?.type === 'giveup') return null
    if (a?.type === 'reveal') return s.giveup.length < needed(s) ? '还需要更多人同意' : str(a.answer, 1000) ? null : '汤底没有取到'
    return '无法识别的操作'
  },
  reduce(s, seat, a) {
    if (a.type === 'pick') return { state: { ...s, phase: 'ask', puzzle: { id: a.puzzle.id, title: a.puzzle.title, surface: a.puzzle.surface, level: a.puzzle.level } }, events: [{ type: 'serve' }] }
    if (a.type === 'line') {
      const { question, guess, verdict, label, note } = a.line
      const lines = [...s.lines, { seat, question, guess: !!guess, verdict, label, note }].slice(-200)
      const solved = verdict === 'solved'
      return { state: { ...s, lines, ...(solved ? { phase: 'over' as const, winner: seat, answer: a.answer! } : {}) }, events: [{ type: 'line', verdict, seat }] }
    }
    if (a.type === 'giveup') return { state: { ...s, giveup: s.giveup.includes(seat) ? s.giveup.filter((x) => x !== seat) : [...s.giveup, seat] }, events: [{ type: 'giveup' }] }
    return { state: { ...s, phase: 'over', answer: a.answer }, events: [{ type: 'reveal' }] }
  },
  result: (s) => (s.phase !== 'over' ? null : { winners: s.winner === null ? [] : [s.winner], reason: s.winner === null ? '大家一起看了汤底' : `问了 ${s.lines.length} 次，猜中了真相` }),
  score: (s, seat) => s.lines.filter((l) => l.seat === seat).length,
  ai: () => ({ type: 'giveup' }),
}
