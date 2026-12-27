/** 谁是卧底：发词 → 轮流描述 → 同时投票 → 淘汰。卧底不知道自己是卧底，只有白板知道自己没有词。 */
import { rngFrom, shuffle } from '../core/rng'
import type { GameEngine, Seat } from '../core/types'
import { pickPair } from './words'

export type Role = 'civilian' | 'undercover' | 'blank'
export const ROLE_NAME: Record<Role, string> = { civilian: '平民', undercover: '卧底', blank: '白板' }
/** blankGuess：白板被投出后能猜一次平民词；holdout：卧底要撑到平民只剩 1 人；llm：由大模型现编词语，默认用内置词库 */
export interface UndercoverOptions { blank: boolean; seconds: number; theme: string; blankGuess?: boolean; holdout?: boolean; llm?: boolean; extVersion?: number; xSayLimit?: number; xRevealTogether?: boolean }
export interface UndercoverState {
  options: UndercoverOptions
  /** guess：刚被投出的白板在猜平民词 */
  phase: 'deal' | 'describe' | 'vote' | 'guess' | 'reveal' | 'over'
  /** 未公开的身份为 null（只有完整状态里全有值） */
  roles: Array<Role | null>
  words: { civilian: string; undercover: string } | null
  /** 视角字段：自己的词；白板为空字符串，观战为 null */
  mine: string | null
  idleRounds?: number
  droppedSays?: number
  round: number
  order: Seat[]
  turn: number
  alive: boolean[]
  says: Array<{ round: number; seat: Seat; text: string }>
  /** null 未投，-1 弃票，-2 已投但暂不公开 */
  votes: Array<number | null>
  /** 平票加赛时的候选人 */
  tie: Seat[] | null
  out: { seat: Seat; role: Role } | null
  /** 白板这一轮猜了什么，没猜就是空字符串；以前开的房间没有这一项 */
  guess?: { seat: Seat; text: string; hit: boolean } | null
  tally: number[]
  endsAt: number
  winner: 'civilian' | 'undercover' | 'blank' | null
}
export type UndercoverAction = { type: 'deal' } | { type: 'words'; civilian: string; undercover: string } | { type: 'say'; text: string } | { type: 'vote'; target: number } | { type: 'guess'; text: string } | { type: 'pass' } | { type: 'time' }

const GAG_SAY = '（禁言中，没有发言）'
const DEAL_MS = 25_000, REVEAL_MS = 7_000, GUESS_MS = 25_000
/** 比对时不看空格和标点，和后端 hub.py 的 _bare 同一套 */
const clean = (text: string) => text.replace(/[\s，。！？,.!?~～·-]/g, '').toLowerCase()
const word = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 8
const seatsAlive = (s: UndercoverState) => s.alive.flatMap((a, i) => (a ? [i] : []))
export const speaker = (s: UndercoverState) => (s.phase === 'describe' ? s.order[s.turn] ?? null : null)
export const candidates = (s: UndercoverState) => s.tie ?? seatsAlive(s)

function describe(s: UndercoverState, now: number, rand: number): UndercoverState {
  const alive = seatsAlive(s)
  const start = rand % alive.length
  return { ...s, phase: 'describe', order: [...alive.slice(start), ...alive.slice(0, start)], turn: 0, tie: null, votes: s.alive.map(() => null), endsAt: now + s.options.seconds * 1000 }
}
const vote = (s: UndercoverState, now: number, tie: Seat[] | null): UndercoverState => ({ ...s, phase: 'vote', tie, votes: s.alive.map(() => null), endsAt: now + Math.max(30, s.options.seconds) * 1000 })

function count(s: UndercoverState, now: number): UndercoverState {
  const tally = s.alive.map((_, i) => s.votes.filter((v) => v === i).length)
  const top = Math.max(...tally)
  const leaders = top > 0 ? tally.flatMap((n, i) => (n === top ? [i] : [])) : []
  if ((s.idleRounds ?? 0) >= 3 && s.votes.filter(v => v === -3).length * 2 > seatsAlive(s).length)
    return { ...s, phase: 'over', out: null, tally, endsAt: now }
  // 第一次平票加赛一轮；再平票则本轮无人出局
  if (leaders.length > 1 && !s.tie) return { ...vote(s, now, leaders), tally }
  const seat = leaders.length === 1 ? leaders[0]! : null
  if (seat === null) {
    const idleRounds = (s.idleRounds ?? 0) + 1
    return { ...s, idleRounds, phase: 'reveal', out: null, tally, endsAt: now + REVEAL_MS }
  }
  const next: UndercoverState = { ...s, idleRounds: 0, phase: 'reveal', alive: s.alive.map((a, i) => a && i !== seat), out: { seat, role: s.roles[seat]! }, tally, endsAt: now + REVEAL_MS }
  // 先让白板猜，猜完再论胜负；这时不能把结果写进状态，不然词就公开了
  return s.options.blankGuess && s.roles[seat] === 'blank' ? { ...next, phase: 'guess', endsAt: now + GUESS_MS } : { ...next, winner: winnerOf(next) }
}
/** 照场上剩下的人算谁赢了：白板和卧底算一边 */
function winnerOf(s: UndercoverState): UndercoverState['winner'] {
  const left = (good: boolean) => s.alive.filter((a, i) => a && (s.roles[i] === 'civilian') === good).length
  const good = left(true), bad = left(false)
  return bad === 0 ? 'civilian' : (s.options.holdout ? good <= 1 : bad >= good) ? 'undercover' : null
}
/** 白板猜完了：猜中当场独赢，没猜中或不猜就照原来的规则算 */
function guessed(s: UndercoverState, text: string, now: number): { state: UndercoverState; events: Array<{ type: string; seat: Seat; hit: boolean }> } {
  const { seat } = s.out!, hit = !!clean(text) && clean(text) === clean(s.words!.civilian)
  return { state: { ...s, phase: 'reveal', guess: { seat, text, hit }, winner: hit ? 'blank' : winnerOf(s), endsAt: now + REVEAL_MS }, events: [{ type: 'guess', seat, hit }] }
}

export const engine: GameEngine<UndercoverState, UndercoverAction, UndercoverOptions> = {
  defaultOptions: { blank: false, seconds: 60, theme: '', blankGuess: false, holdout: false, llm: false },
  init(players, seed, options, now) {
    const n = players.length
    const bad: Role[] = n >= 7 ? ['undercover', 'undercover'] : ['undercover']
    if (options.blank && n >= 5) bad.push('blank')
    const roles = shuffle(rngFrom(seed), [...bad, ...Array.from({ length: n - bad.length }, () => 'civilian' as Role)])
    return {
      options: { blank: !!options.blank, seconds: Math.min(180, Math.max(20, Number(options.seconds) || 60)), theme: String(options.theme ?? '').slice(0, 20), blankGuess: !!options.blankGuess, holdout: !!options.holdout, llm: !!options.llm,
        ...(options.extVersion === 1 && (options.xSayLimit === 8 || options.xSayLimit === 12) ? { xSayLimit: options.xSayLimit } : {}),
        ...(options.extVersion === 1 && options.xRevealTogether === true ? { xRevealTogether: true } : {}),
      },
      phase: 'deal', roles, words: null, mine: null, round: 1, order: [], turn: 0, alive: roles.map(() => true), says: [], votes: roles.map(() => null), tie: null, out: null, guess: null, tally: [], endsAt: now + DEAL_MS, winner: null,
    }
  },
  active(s) {
    if (s.phase === 'deal') return [0]
    if (s.phase === 'describe') return [speaker(s)!]
    if (s.phase === 'vote') return seatsAlive(s).filter((i) => s.votes[i] === null)
    if (s.phase === 'guess') return [s.out!.seat]
    return []
  },
  validate(s, seat, action, ctx) {
    switch (action?.type) {
      case 'deal': return s.phase === 'deal' ? null : '已经发过词了'
      // 仅本地和旧复盘保留手动发词，联机裁判拒绝该请求。
      case 'words': return s.phase !== 'deal' ? '已经发过词了' : word(action.civilian) && word(action.undercover) && action.civilian.trim() !== action.undercover.trim() ? null : '词语不合适'
      case 'say': {
        if (s.phase !== 'describe' || speaker(s) !== seat) return '还没轮到你描述'
        if (typeof action.text !== 'string' || !action.text.trim()) return '说点什么吧'
        if (s.options.xSayLimit && action.text !== GAG_SAY && [...action.text.trim()].length > s.options.xSayLimit) return '请缩短到 ' + s.options.xSayLimit + ' 字以内'
        if (action.text.length > 40) return '一句话就够，最多 40 个字'
        const mine = s.words && (s.roles[seat] === 'undercover' ? s.words.undercover : s.roles[seat] === 'civilian' ? s.words.civilian : '')
        return mine && action.text.includes(mine) ? '描述里不能出现你的词' : null
      }
      case 'vote': {
        if (s.phase !== 'vote' || !s.alive[seat]) return '现在不能投票'
        if (s.votes[seat] !== null) return '你已经投过了'
        if (action.target === -1 || (action.target === -3 && (s.idleRounds ?? 0) >= 3)) return null
        if (!Number.isInteger(action.target) || !candidates(s).includes(action.target)) return '不能投给他'
        return action.target === seat ? '不能投自己' : null
      }
      case 'guess':
      case 'pass': {
        if (s.phase !== 'guess' || s.out!.seat !== seat) return '只有刚被投出的白板能猜词'
        if (action.type === 'pass') return null
        if (typeof action.text !== 'string' || !clean(action.text)) return '写一个词再猜'
        return action.text.trim().length > 8 ? '词最多 8 个字' : null
      }
      case 'time': return ctx.now >= s.endsAt - 50 && s.phase !== 'over' ? null : '时间还没到'
      default: return '无法识别的操作'
    }
  },
  reduce(s, seat, action, ctx) {
    const speak = (state: UndercoverState, text: string) => {
      const history = [...state.says, { round: state.round, seat: speaker(state)!, text }]
      const next = { ...state, says: history.slice(-80), droppedSays: (state.droppedSays ?? 0) + Math.max(0, history.length - 80), turn: state.turn + 1, endsAt: ctx.now + state.options.seconds * 1000 }
      return next.turn >= next.order.length ? vote(next, ctx.now, null) : next
    }
    const settle = (state: UndercoverState) => ({ state, events: [{ type: state.phase === 'vote' ? 'tie' : 'out', seat: state.out?.seat ?? null }] })
    switch (action.type) {
      case 'words': return { state: describe({ ...s, words: { civilian: action.civilian.trim(), undercover: action.undercover.trim() } }, ctx.now, ctx.rand), events: [{ type: 'deal' }] }
      case 'say': return { state: speak(s, s.options.xSayLimit && action.text === GAG_SAY ? '……' : action.text.trim()), events: [{ type: 'say', seat }] }
      case 'vote': {
        const next = { ...s, votes: s.votes.map((v, i) => (i === seat ? action.target : v)) }
        return seatsAlive(next).every((i) => next.votes[i] !== null) ? settle(count(next, ctx.now)) : { state: next, events: [{ type: 'vote', seat }] }
      }
      case 'guess': return guessed(s, action.text.trim(), ctx.now)
      case 'pass': return guessed(s, '', ctx.now)
      case 'deal':
      case 'time': {
        if (s.phase === 'deal') { const [a, b] = pickPair(rngFrom(ctx.rand), s.options.theme); return { state: describe({ ...s, words: { civilian: a, undercover: b } }, ctx.now, ctx.rand), events: [{ type: 'deal' }] } }
        if (s.phase === 'describe') return { state: speak(s, '……'), events: [{ type: 'say', seat: speaker(s)! }] }
        if (s.phase === 'vote') return settle(count(s, ctx.now))
        if (s.phase === 'guess') return guessed(s, '', ctx.now)
        if (s.winner) return { state: { ...s, phase: 'over' }, events: [] }
        return { state: describe({ ...s, round: s.round + 1, out: null, guess: null }, ctx.now, ctx.rand), events: [{ type: 'round' }] }
      }
    }
  },
  result(s) {
    if (s.phase !== 'over' || !s.words) return null
    const words = `平民词「${s.words.civilian}」，卧底词「${s.words.undercover}」`
    if (!s.winner) return { winners: [], reason: '连续无人出局，过半玩家同意和局。' + words }
    if (s.winner === 'blank') return { winners: [s.guess!.seat], reason: `白板猜中了平民词，独自获胜。${words}` }
    const winners = s.roles.flatMap((r, i) => ((r === 'civilian') === (s.winner === 'civilian') ? [i] : []))
    return { winners, reason: words }
  },
  view(s, seat) {
    const role = seat === null ? null : s.roles[seat]
    const open = s.phase === 'over' || (s.phase === 'reveal' && s.winner !== null)
    return {
      ...s, words: open ? s.words : null,
      says: s.options.xRevealTogether && s.phase === 'describe'
        ? s.says.map(x => x.round === s.round && x.seat !== seat ? { ...x, text: '已交' } : x)
        : s.says,
      mine: !s.words || seat === null ? null : role === 'blank' ? '' : role === 'undercover' ? s.words.undercover : s.words.civilian,
      roles: s.roles.map((r, i) => (open || !s.alive[i] ? r : null)),
      votes: s.phase === 'vote' ? s.votes.map((v, i) => (v === null || i === seat ? v : -2)) : s.votes,
    }
  },
  deadline: (s) => (s.phase === 'over' ? null : { at: s.endsAt, seat: 0, action: { type: 'time' } }),
  // 只在托管时用到
  ai(s, _seat, _difficulty, rng) {
    if (s.phase === 'vote') return { type: 'vote', target: -1 }
    if (s.phase === 'guess') return { type: 'pass' }
    if (s.phase === 'describe') return { type: 'say', text: s.options.xSayLimit || s.options.xRevealTogether ? '……' : '（暂时离开，先跳过）' }
    const [civilian, undercover] = pickPair(rng, s.options.theme)
    return { type: 'words', civilian, undercover }
  },
}
