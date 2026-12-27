/** 你画我猜：轮流当画手，其余人抢答；越早猜中分越高，画手按猜中人数得分。笔迹不进状态，走实时通道。 */
import { rngFrom, shuffle } from '../core/rng'
import type { GameEngine, Seat } from '../core/types'
import { WORDS, type DrawWord } from './words'

export interface DrawOptions { rounds: number; seconds: number; extVersion?: number; xEarlyHint?: boolean; xSprintSec?: number }
export interface GuessLine { seat: Seat; text: string; hit: boolean; close: boolean }
export interface DrawState {
  galleryId?: number
  options: DrawOptions
  seats: number
  /** 第几位画手，从 0 开始；总数 = 人数 × 轮数 */
  turn: number
  phase: 'choose' | 'draw' | 'reveal' | 'over'
  choices: DrawWord[]
  /** 猜题者视角为 null */
  word: DrawWord | null
  /** 公开提示：字数、类别、已翻开的字 */
  length: number
  category: string | null
  opened: Array<string | null>
  solved: Seat[]
  /** 托管中的猜题者，不再等他们作答 */
  away: Seat[]
  lines: GuessLine[]
  scores: number[]
  gained: number[]
  assisted?: boolean
  startedAt: number
  endsAt: number
  used: string[]
  /** 每一轮的答案，结束后画廊里展示 */
  history: Array<{ seat: Seat; word: string; solved: number }>
}
export type DrawAction = { type: 'choose'; index: number } | { type: 'guess'; text: string } | { type: 'assist' } | { type: 'giveup' } | { type: 'away' } | { type: 'time' }

const CHOOSE_MS = 15_000
const REVEAL_MS = 6_000
export const drawerOf = (s: { turn: number; seats: number }) => s.turn % s.seats
const clean = (text: string) => text.replace(/[\s，。！？,.!?~～·-]/g, '').toLowerCase()

function deal(s: DrawState, rand: number, now: number): DrawState {
  const fresh = WORDS.filter((w) => !s.used.includes(w.text))
  const choices = shuffle(rngFrom(rand), fresh.length >= 3 ? fresh : WORDS).slice(0, 3)
  return { ...s, ...(s.options.xEarlyHint ? { assisted: false } : {}), phase: 'choose', choices, word: null, length: 0, category: null, opened: [], solved: [], away: [], lines: [], gained: s.scores.map(() => 0), startedAt: now, endsAt: now + CHOOSE_MS }
}
function begin(s: DrawState, index: number, now: number): DrawState {
  const word = s.choices[index]!
  return { ...s, phase: 'draw', word, length: word.text.length, category: null, opened: [...word.text].map(() => null), used: [...s.used, word.text].slice(-120), choices: [], startedAt: now, endsAt: now + s.options.seconds * 1000 }
}
function reveal(s: DrawState, now: number): DrawState {
  const drawer = drawerOf(s)
  const gained = [...s.gained]
  gained[drawer] = Math.max(0, Math.min(12, s.solved.length * 4) - (s.assisted ? 2 : 0))
  return { ...s, phase: 'reveal', gained, opened: [...s.word!.text], category: s.word!.hint, scores: s.scores.map((v, i) => v + gained[i]!), endsAt: now + REVEAL_MS, history: [...s.history, { seat: drawer, word: s.word!.text, solved: s.solved.length }] }
}
export const HINT_PERCENT = { category: 35, char: 70 } as const
/** 按已用时比例给类别，随后翻开一个字（两字以上）。 */
function hintDue(s: DrawState): { at: number; kind: 'category' | 'char' } | null {
  const span = s.options.seconds * 1000
  if (s.category === null) return { at: s.startedAt + span * HINT_PERCENT.category / 100, kind: 'category' }
  if (s.length > 1 && s.opened.every((c) => c === null)) return { at: s.startedAt + span * HINT_PERCENT.char / 100, kind: 'char' }
  return null
}

export function canAssist(s: DrawState, now: number) {
  const hint = hintDue(s)
  return s.phase === 'draw' && !!s.options.xEarlyHint && !s.assisted && !!hint && now < Math.min(hint.at, s.endsAt)
}
function publishHint(s: DrawState, rand: number): DrawState {
  if (s.category === null) return { ...s, category: s.word!.hint }
  const at = rand % s.length
  return { ...s, opened: [...s.word!.text].map((c, i) => i === at ? c : null) }
}

export const engine: GameEngine<DrawState, DrawAction, DrawOptions> = {
  defaultOptions: { rounds: 2, seconds: 80 },
  init(players, seed, options, now) {
    const zero = players.map(() => 0)
    const base: DrawState = {
      options: { rounds: Math.min(4, Math.max(1, Number(options.rounds) || 2)), seconds: Math.min(180, Math.max(40, Number(options.seconds) || 80)) },
      galleryId: now, seats: players.length, turn: 0, phase: 'choose', choices: [], word: null, length: 0, category: null, opened: [], solved: [], away: [], lines: [], scores: zero, gained: zero, startedAt: now, endsAt: now, used: [], history: [],
    }
    if (options.extVersion === 1 && options.xEarlyHint === true) base.options.xEarlyHint = true
    if (options.extVersion === 1 && (options.xSprintSec === 10 || options.xSprintSec === 15)) base.options.xSprintSec = options.xSprintSec
    return deal(base, seed, now)
  },
  active(s) {
    if (s.phase === 'choose') return [drawerOf(s)]
    // 画手也算在内：他走了由托管替他跳过，不让大家对着白纸等满整轮
    if (s.phase === 'draw') return Array.from({ length: s.seats }, (_, i) => i).filter((i) => i === drawerOf(s) || (!s.solved.includes(i) && !s.away.includes(i)))
    return []
  },
  validate(s, seat, action, ctx) {
    if (s.phase === 'over') return '游戏已经结束'
    const drawer = drawerOf(s)
    switch (action?.type) {
      case 'choose':
        if (s.phase !== 'choose' || seat !== drawer) return '现在不能选词'
        return Number.isInteger(action.index) && s.choices[action.index] ? null : '没有这个词'
      case 'assist': return drawer === seat && canAssist(s, ctx.now) ? null : '当前不能提前提示'
      case 'guess':
        if (s.options.xSprintSec && ctx.now >= s.endsAt) return '作画已截止'
        if (s.phase !== 'draw') return '还没开始画'
        if (seat === drawer) return '画手不能猜'
        if (s.solved.includes(seat)) return '你已经猜中了'
        return typeof action.text === 'string' && clean(action.text) && action.text.length <= 20 ? null : '写点什么再发'
      case 'giveup': return s.phase === 'draw' && seat === drawer ? null : '只有画手可以跳过'
      case 'away': return s.phase === 'draw' && seat !== drawer && !s.solved.includes(seat) ? null : '现在不需要这样做'
      case 'time': {
        const hint = s.phase === 'draw' ? hintDue(s) : null
        return ctx.now >= Math.min(s.endsAt, hint?.at ?? Infinity) - 50 ? null : '时间还没到'
      }
      default: return '无法识别的操作'
    }
  },
  reduce(s, seat, action, ctx) {
    switch (action.type) {
      case 'choose': return { state: begin(s, action.index, ctx.now), events: [{ type: 'start' }] }
      case 'assist': return { state: { ...publishHint(s, ctx.rand), assisted: true }, events: [{ type: 'hint' }] }
      case 'giveup': return { state: reveal(s, ctx.now), events: [{ type: 'reveal' }] }
      case 'away': {
        const next: DrawState = { ...s, away: [...s.away.filter((i) => i !== seat), seat] }
        // 猜中的人加上离开的人已经是全部：没人要猜了，不用干等
        const all = s.solved.length > 0 && next.solved.length + next.away.length >= s.seats - 1
        return { state: all ? reveal(next, ctx.now) : next, events: all ? [{ type: 'reveal' }] : [] }
      }
      case 'guess': {
        const answer = clean(s.word!.text), text = clean(action.text)
        const hit = text === answer
        // 差一个字：只提示本人，不公开
        const close = !hit && text.length === answer.length && answer.length > 1 && [...text].filter((c, i) => c === answer[i]).length === answer.length - 1
        const lines = [...s.lines, { seat, text: hit ? '猜中了' : action.text.trim(), hit, close }].slice(-40)
        const away = s.away.filter((i) => i !== seat)
        if (!hit) return { state: { ...s, lines, away }, events: [{ type: 'guess', seat, close }] }
        const endsAt = !s.solved.length && s.options.xSprintSec ? Math.min(s.endsAt, ctx.now + s.options.xSprintSec * 1000) : s.endsAt
        const left = Math.max(0, (s.startedAt + s.options.seconds * 1000 - ctx.now) / (s.options.seconds * 1000))
        const gained = [...s.gained]
        gained[seat] = Math.round(4 + left * 6) + (s.solved.length ? 0 : 2)
        const next: DrawState = { ...s, lines, gained, away, endsAt, solved: [...s.solved, seat] }
        const all = next.solved.length + away.length >= s.seats - 1
        return { state: all ? reveal(next, ctx.now) : next, events: [{ type: 'hit', seat }, ...(all ? [{ type: 'reveal' }] : [])] }
      }
      case 'time': {
        if (s.phase === 'choose') return { state: begin(s, ctx.rand % s.choices.length, ctx.now), events: [{ type: 'start' }] }
        if (s.phase === 'draw') {
          const hint = ctx.now >= s.endsAt - 50 ? null : hintDue(s)
          if (!hint) return { state: reveal(s, ctx.now), events: [{ type: 'reveal' }] }
          return { state: publishHint(s, ctx.rand), events: [{ type: 'hint' }] }
        }
        const turn = s.turn + 1
        if (turn >= s.seats * s.options.rounds) return { state: { ...s, phase: 'over' }, events: [] }
        return { state: deal({ ...s, turn }, ctx.rand, ctx.now), events: [{ type: 'turn' }] }
      }
    }
  },
  result(s) {
    if (s.phase !== 'over') return null
    const best = Math.max(...s.scores)
    return { winners: s.scores.flatMap((v, i) => (v === best ? [i] : [])), scores: s.scores, reason: `一共画了 ${s.history.length} 幅` }
  },
  view(s, seat) {
    const drawer = drawerOf(s)
    const open = seat === drawer || s.phase === 'reveal' || s.phase === 'over'
    return {
      ...s, word: open ? s.word : null, choices: seat === drawer ? s.choices : [], used: [],
      // 「很接近」只有本人和画手知道
      lines: s.lines.map((l) => ({ ...l, close: l.close && (l.seat === seat || seat === drawer) })),
    }
  },
  viewEvents: (events, seat) => events.map((e) => (e.type === 'guess' ? { ...e, close: e.close && e.seat === seat } : e)),
  score: (s, seat) => s.scores[seat]!,
  deadline(s) {
    if (s.phase === 'over') return null
    const hint = s.phase === 'draw' ? hintDue(s) : null
    return { at: Math.min(s.endsAt, hint?.at ?? Infinity), seat: drawerOf(s), action: { type: 'time' } }
  },
  // 只在有人离开被托管时用到：替他选词，轮到他画就跳过；轮到猜题就不等他
  ai: (s, seat) => (s.phase === 'choose' ? { type: 'choose', index: 0 } : { type: seat === drawerOf(s) ? 'giveup' : 'away' }),
}
