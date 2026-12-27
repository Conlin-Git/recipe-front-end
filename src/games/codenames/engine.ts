import { pick, rngFrom, shuffle } from '../core/rng'
import type { Difficulty, GameEngine, GameEvent, Seat } from '../core/types'
import { ALIASES, LEXICON, THEMES, WORDS } from './words'

export const RED = 0, BLUE = 1, NEUTRAL = 2, ASSASSIN = 3
export type Team = 0 | 1
/** 0 红队，1 蓝队，2 路人，3 刺客 */
export type Color = 0 | 1 | 2 | 3
/** 线索数字「无限」 */
export const UNLIMITED = -1
export const TEAM_NAME = ['红队', '蓝队'] as const

export interface Role { team: Team; master: boolean; ai: boolean }
export interface ClueRecord { team: Team; word: string; count: number; picks: Array<{ at: number; color: Color }> }
export interface CodenamesState {
  words: string[]
  /** 身份分布；没有权限看的格子为 null */
  key: Array<Color | null>
  open: boolean[]
  seats: Role[]
  /** 该队线索由系统给出 */
  auto: [boolean, boolean]
  /** 代系统出线索的 AI 座位（这样能用上大模型）；没有 AI 座位时由引擎直接给出 */
  clerk: Seat | null
  first: Team
  turn: Team
  phase: 'clue' | 'guess' | 'over'
  /** 本轮还能翻几张，UNLIMITED 为不限 */
  left: number
  relay?: number[]
  carry?: number[]
  history: ClueRecord[]
  /** 各座位标记的格子，只有本队可见 */
  marks: number[][]
  winner: Team | null
  reason: string
  /** AI 座位是否先问大模型；默认只用本地词库和联想规则 */
  llm: boolean
  /** 出线索、猜词各限时多少秒，0 为不限；以前开的房间没有这两项 */
  seconds?: number
  /** 这一步的截止时间，不限时为 0 */
  endsAt?: number
  idleTurns?: number
  paused?: boolean
}
export type CodenamesAction = { type: 'clue'; word: string; count: number } | { type: 'flip'; at: number } | { type: 'mark'; at: number } | { type: 'stop' } | { type: 'time' } | { type: 'resume' }
export interface CodenamesOptions { aiSpymaster: boolean; llm?: boolean; seconds?: number; extVersion?: number; xCarryGuess?: boolean; xRelayCells?: number }
const LIMITS = [0, 90, 180]

export const teamOf = (seat: Seat): Team => (seat % 2) as Team
/** 该队还没翻开的张数。总数固定，不依赖身份分布，队员也能算 */
export function remaining(s: CodenamesState, team: Team): number {
  return (team === s.first ? 9 : 8) - s.open.filter((open, at) => open && s.key[at] === team).length
}
export const currentClue = (s: CodenamesState): ClueRecord | null => (s.phase === 'guess' ? s.history.at(-1) ?? null : null)
/** 本轮出线索的座位 */
export function clueGiver(s: CodenamesState): Seat | null {
  return s.auto[s.turn] ? s.clerk : s.seats.findIndex((r) => r.team === s.turn && r.master)
}
const isAgent = (s: CodenamesState, seat: Seat) => s.seats[seat]?.team === s.turn && !s.seats[seat]!.master

/** 线索合法性：场上未翻开的词不能与线索相同或互相包含 */
export function clueProblem(s: CodenamesState, word: unknown, count: unknown): string | null {
  if (typeof word !== 'string') return '线索格式不对'
  if (!/^[\u4e00-\u9fa5]{2,6}$/.test(word) && !/^[a-z]{2,20}$/i.test(word)) return '线索要是 2–6 个汉字，或者一个英文单词'
  if (!Number.isInteger(count) || (count as number) < UNLIMITED || (count as number) > 9) return '数字要在 0–9 之间，或选无限'
  const clash = s.words.find((w, at) => !s.open[at] && (w.includes(word) || word.includes(w)))
  return clash ? `线索不能和场上的「${clash}」相同或互相包含` : null
}

/** 这一步限到什么时候 */
const until = (s: CodenamesState, now: number) => (s.seconds ? now + s.seconds * 1000 : 0)
function giveClue(s: CodenamesState, word: string, count: number, now: number, events: GameEvent[]): CodenamesState {
  events.push({ type: 'clue', team: s.turn, word, count })
  const bonus = count > 0 ? s.carry?.[s.turn] ?? 0 : 0
  const spent = bonus ? { carry: s.carry!.map((n, i) => i === s.turn ? 0 : n) } : {}
  return { ...s, ...spent, phase: 'guess', endsAt: until(s, now), left: count === UNLIMITED || count === 0 ? UNLIMITED : count + 1 + bonus, history: [...s.history, { team: s.turn, word, count, picks: [] }] }
}
/** 开始某队的回合；没有真人或 AI 能出线索时由系统直接给 */
function beginTurn(s: CodenamesState, team: Team, rng: () => number, now: number, events: GameEvent[]): CodenamesState {
  const next: CodenamesState = { ...s, turn: team, phase: 'clue', endsAt: until(s, now), left: 0, marks: s.seats.map(() => []) }
  events.push({ type: 'turn', team })
  if (!next.auto[team] || next.clerk !== null) return next
  const { word, count } = thinkClue(next, 'hard', rng)
  return giveClue(next, word, count, now, events)
}

export const engine: GameEngine<CodenamesState, CodenamesAction, CodenamesOptions> = {
  defaultOptions: { aiSpymaster: false, llm: false, seconds: 0 },
  init(players, seed, options, now) {
    const rng = rngFrom(seed)
    const first: Team = rng() < 0.5 ? RED : BLUE
    const second = (1 - first) as Team
    const key = shuffle<Color>(rng, [...Array<Color>(9).fill(first), ...Array<Color>(8).fill(second), ...Array<Color>(7).fill(NEUTRAL), ASSASSIN])
    // 一个人的队伍没法既出线索又猜，队长交给系统
    const auto = ([RED, BLUE] as Team[]).map((team) => !!options.aiSpymaster || players.filter((p) => teamOf(p.seat) === team).length < 2) as [boolean, boolean]
    const seats = players.map((p) => ({ team: teamOf(p.seat), master: !auto[teamOf(p.seat)] && p.seat < 2, ai: p.kind === 'ai' }))
    const clerk = auto.includes(true) ? players.find((p) => p.kind === 'ai')?.seat ?? null : null
    const state: CodenamesState = {
      words: shuffle(rng, WORDS).slice(0, 25), key, open: Array<boolean>(25).fill(false), seats, auto, clerk, first, turn: first,
      phase: 'clue', left: 0, history: [], marks: seats.map(() => []), winner: null, reason: '', llm: !!options.llm,
      seconds: LIMITS.includes(Number(options.seconds)) ? Number(options.seconds) : 0, endsAt: 0,
    }
    if (options.extVersion === 1 && options.xCarryGuess === true) state.carry = [0, 0]
    if (options.extVersion === 1 && (options.xRelayCells === 1 || options.xRelayCells === 2)) {
      state.relay = shuffle(rngFrom(seed ^ 0x52454c59), state.words.map((_, i) => i)).slice(0, options.xRelayCells)
    }
    return beginTurn(state, first, rng, now, [])
  },
  active(s) {
    if (s.phase === 'over' || s.paused) return []
    if (s.phase === 'clue') { const seat = clueGiver(s); return seat === null ? [] : [seat] }
    const agents = s.seats.map((_, seat) => seat).filter((seat) => isAgent(s, seat))
    // 队里有真人时由真人决定，AI 队员不抢着翻
    const humans = agents.filter((seat) => !s.seats[seat]!.ai)
    return humans.length ? humans : agents.slice(0, 1)
  },
  validate(s, seat, action, ctx) {
    if (s.phase === 'over') return '对局已经结束'
    if (!action || typeof action !== 'object' || !s.seats[seat]) return '无法识别的操作'
    if (s.paused) return action.type === 'resume' && !s.seats[seat]!.ai ? null : '已暂停，请在座玩家继续'
    if (action.type === 'resume') return '当前未暂停'
    if (action.type === 'time') return !s.seconds ? '这一局不限时' : ctx.now >= s.endsAt! - 50 ? null : '时间还没到'
    if (action.type === 'clue') {
      if (s.phase !== 'clue') return '现在是猜词阶段'
      return seat === clueGiver(s) ? clueProblem(s, action.word, action.count) : '现在不该你出线索'
    }
    if (s.phase !== 'guess') return '等队长给出线索'
    if (!isAgent(s, seat)) return s.seats[seat]!.team === s.turn ? '队长不能翻牌' : '现在是对方的回合'
    if (action.type === 'stop') return s.history.at(-1)!.picks.length ? null : '每轮至少要翻一张'
    if (action.type !== 'flip' && action.type !== 'mark') return '无法识别的操作'
    if (!Number.isInteger(action.at) || action.at < 0 || action.at >= 25) return '位置不对'
    return s.open[action.at] ? '这张已经翻开了' : null
  },
  reduce(s, seat, action, ctx) {
    const events: GameEvent[] = []
    const foe = (1 - s.turn) as Team
    if (action.type === 'resume') {
      const next = { ...s, paused: false, idleTurns: 0 }
      return { state: beginTurn(next, s.turn, rngFrom(ctx.rand), ctx.now, events), events }
    }
    if (action.type === 'time') {
      const rng = rngFrom(ctx.rand)
      events.push({ type: 'late', phase: s.phase, team: s.turn })
      if (s.phase === 'guess') {
        const idleTurns = s.history.at(-1)?.picks.length ? 0 : (s.idleTurns ?? 0) + 1
        if (idleTurns >= 4 && s.seats.some(r => !r.ai)) {
          return { state: { ...s, paused: true, idleTurns, turn: foe, phase: 'clue', left: 0, endsAt: 0, marks: s.seats.map(() => []) }, events }
        }
        s = { ...s, idleTurns }
      }
      // 出线索超时：系统替他给一条最稳的。猜词超时：翻没翻过都换边
      return { state: s.phase === 'clue' ? giveClue(s, thinkClue(s, 'hard', rng).word, 1, ctx.now, events) : beginTurn(s, foe, rng, ctx.now, events), events }
    }
    if (action.type === 'clue') return { state: giveClue(s, action.word, action.count, ctx.now, events), events }
    if (action.type === 'mark') {
      const mine = s.marks[seat]!
      const on = !mine.includes(action.at)
      const marks = s.marks.map((list, i) => (i === seat ? (on ? [...list, action.at] : list.filter((at) => at !== action.at)) : list))
      return { state: { ...s, marks }, events: [{ type: 'mark', seat, at: action.at, on }] }
    }
    if (action.type === 'stop') {
      const saved = s.carry && s.left > 0 ? { ...s, carry: s.carry.map((n, i) => i === s.turn ? 1 : n) } : s
      return { state: beginTurn(saved, foe, rngFrom(ctx.rand), ctx.now, events), events }
    }

    const { at } = action
    const color = s.key[at]!
    const clue = s.history.at(-1)!
    let next: CodenamesState = {
      ...s, ...(s.idleTurns ? { idleTurns: 0 } : {}),
      open: s.open.map((open, i) => open || i === at),
      marks: s.marks.map((list) => list.filter((i) => i !== at)),
      history: [...s.history.slice(0, -1), { ...clue, picks: [...clue.picks, { at, color }] }],
      left: s.left === UNLIMITED ? UNLIMITED : s.left - 1,
    }
    events.push({ type: 'flip', at, seat, team: s.turn, color })
    const win = (team: Team, reason: string) => { events.push({ type: 'win', team }); next = { ...next, phase: 'over', winner: team, reason } }
    if (color === ASSASSIN) win(foe, `${TEAM_NAME[s.turn]}翻到了刺客「${s.words[at]}」`)
    else if (!remaining(next, RED)) win(RED, '红队的特工全部现身')
    else if (!remaining(next, BLUE)) win(BLUE, '蓝队的特工全部现身')
    else if (color === s.turn && next.left !== UNLIMITED && s.relay?.includes(at)) {
      next.left++
      events.push({ type: 'relay', at })
    }
    else if (color !== s.turn || next.left === 0) next = beginTurn(next, foe, rngFrom(ctx.rand), ctx.now, events)
    return { state: next, events }
  },
  result(s) {
    if (s.winner === null) return null
    const found = ([RED, BLUE] as Team[]).map((team) => (team === s.first ? 9 : 8) - remaining(s, team))
    return { winners: s.seats.flatMap((r, seat) => (r.team === s.winner ? [seat] : [])), scores: s.seats.map((r) => found[r.team]!), reason: s.reason }
  },
  view(s, seat) {
    const role = seat === null ? undefined : s.seats[seat]
    const all = s.phase === 'over' || !!role?.master || (seat !== null && s.phase === 'clue' && seat === clueGiver(s))
    return {
      ...s,
      key: s.key.map((color, at) => (all || s.open[at] ? color : null)),
      marks: s.marks.map((list, i) => (role && s.seats[i]!.team === role.team ? list : [])),
    }
  },
  viewEvents: (events, seat, s) => events.filter((e) => e.type !== 'mark' || (seat !== null && s.seats[seat]?.team === s.seats[e.seat as Seat]!.team)),
  /** 该队还没翻开的张数 */
  score: (s, seat) => remaining(s, teamOf(seat)),
  deadline: (s) => (s.seconds && !s.paused && s.phase !== 'over' ? { at: s.endsAt!, seat: 0, action: { type: 'time' } } : null),
  ai(s, seat, difficulty, rng) {
    if (s.phase === 'clue') return { type: 'clue', ...thinkClue(s, difficulty, rng) }
    return thinkGuess(s, seat, difficulty, rng)
  },
}

// ================= 离线 AI：靠主题标签联想 =================

/** 线索是人随手打的，可能正好叫 constructor：只认表里自己写着的词 */
const lookup = (table: Record<string, string[]>, key: string): string[] | undefined => (Object.hasOwn(table, key) ? table[key] : undefined)

/** 线索与词的相关度。线索不在标签里时（真人或大模型给的词），按标签重合和字面重合估计。 */
export function relate(clue: string, word: string): number {
  const tags = lookup(LEXICON, word) ?? []
  const rank = tags.indexOf(clue)
  if (rank >= 0) return 10 - rank
  let score = Math.max(0, ...(lookup(ALIASES, clue) ?? []).map((tag, i) => (tags.includes(tag) ? 9 - i - tags.indexOf(tag) : 0)))
  const own = lookup(LEXICON, clue)
  if (own) score += own.filter((tag) => tags.includes(tag)).length * 3
  for (const [i, tag] of tags.entries()) {
    if (clue.includes(tag)) score += 7 - i
    else if ([...tag].some((ch) => clue.includes(ch))) score += 2
  }
  return score + [...word].filter((ch) => clue.includes(ch)).length * 4
}

function thinkClue(s: CodenamesState, difficulty: Difficulty, rng: () => number): { word: string; count: number } {
  const team = s.turn
  const closed = s.words.map((word, at) => ({ word, color: s.key[at]! })).filter((_, at) => !s.open[at])
  const used = new Set(s.history.map((h) => h.word))
  const options: Array<{ word: string; count: number; value: number }> = []
  for (const theme of THEMES) {
    if (clueProblem(s, theme, 1)) continue
    // 队员会按相关度从高到低翻；并列时按最坏情况算，数到第一个非己方词为止
    const ranked = closed.map((c) => ({ ...c, score: relate(theme, c.word) })).filter((c) => c.score >= 6)
      .sort((a, b) => b.score - a.score || Number(a.color === team) - Number(b.color === team))
    // 只有真正带这个主题的词才计数，字面碰巧重合的不算，否则真人队员会摸不着头脑
    const tagged = (c: { word: string; color: Color }) => c.color === team && !!lookup(LEXICON, c.word)?.includes(theme)
    const mine = ranked.filter(tagged).length
    if (!mine) continue
    const stop = ranked.findIndex((c) => c.color !== team)
    const safe = ranked.slice(0, stop < 0 ? undefined : stop).filter(tagged).length
    const deadly = ranked.some((c) => c.color === ASSASSIN)
    const foes = ranked.filter((c) => c.color === 1 - team).length
    const repeat = used.has(theme) ? 3 : 0
    if (difficulty === 'easy') options.push({ word: theme, count: Math.min(2, mine), value: rng() * 4 - (deadly ? 3 : 0) - repeat })
    else if (difficulty === 'normal') options.push({ word: theme, count: Math.min(3, Math.max(1, safe)), value: Math.max(safe, mine * 0.5) - foes * 0.4 - (deadly ? 4 : 0) - repeat + rng() * 0.8 })
    else options.push({ word: theme, count: Math.max(1, safe), value: safe * 2 - (safe ? 0 : foes + 1) - foes * 0.1 - (deadly ? (safe ? 1.5 : 8) : 0) - repeat + rng() * 0.2 })
  }
  options.sort((a, b) => b.value - a.value)
  if (options[0]) return { word: options[0].word, count: options[0].count }
  // 所有主题都和场上的词撞了：给一个中性线索，总能合法
  return { word: ['随便', '直觉', '碰运气'].find((w) => !clueProblem(s, w, 1)) ?? 'guess', count: 1 }
}

function thinkGuess(s: CodenamesState, _seat: Seat, difficulty: Difficulty, rng: () => number): CodenamesAction {
  const clue = s.history.at(-1)!
  const noise = difficulty === 'easy' ? 7 : difficulty === 'normal' ? 2.2 : 0.01
  // 数字 0 表示「和我方词都无关」，反着猜
  const sign = clue.count === 0 ? -1 : 1
  const ranked = s.words.map((word, at) => ({ at, score: sign * relate(clue.word, word) + rng() * noise + (s.left > 0 && s.relay?.includes(at) ? 0.1 : 0) })).filter(({ at }) => !s.open[at]).sort((a, b) => b.score - a.score)
  const goal = clue.count === UNLIMITED ? 3 : Math.max(1, clue.count)
  const best = ranked[0]!
  if (clue.picks.length >= goal || (clue.picks.length && best.score < 3)) return { type: 'stop' }
  return { type: 'flip', at: difficulty === 'easy' && rng() < 0.12 ? pick(rng, ranked).at : best.at }
}
