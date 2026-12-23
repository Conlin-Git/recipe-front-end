/** 谁是卧底：发词 → 轮流描述 → 同时投票 → 淘汰。卧底不知道自己是卧底，只有白板知道自己没有词。 */
import { pick, rngFrom, shuffle } from '../core/rng'
import type { GameEngine, Seat } from '../core/types'

export type Role = 'civilian' | 'undercover' | 'blank'
export const ROLE_NAME: Record<Role, string> = { civilian: '平民', undercover: '卧底', blank: '白板' }
export interface UndercoverOptions { blank: boolean; seconds: number; theme: string }
export interface UndercoverState {
  options: UndercoverOptions
  phase: 'deal' | 'describe' | 'vote' | 'reveal' | 'over'
  /** 未公开的身份为 null（只有完整状态里全有值） */
  roles: Array<Role | null>
  words: { civilian: string; undercover: string } | null
  /** 视角字段：自己的词；白板为空字符串，观战为 null */
  mine: string | null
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
  tally: number[]
  endsAt: number
  winner: 'civilian' | 'undercover' | null
}
export type UndercoverAction = { type: 'words'; civilian: string; undercover: string } | { type: 'say'; text: string } | { type: 'vote'; target: number } | { type: 'time' }

const BUILTIN: Array<[string, string]> = [['饺子', '包子'], ['地铁', '高铁'], ['西瓜', '哈密瓜'], ['吉他', '尤克里里'], ['图书馆', '书店'], ['风衣', '大衣'], ['月饼', '粽子'], ['老虎', '狮子'], ['微波炉', '烤箱'], ['滑雪', '滑冰'], ['闹钟', '计时器'], ['口红', '唇膏']]
const DEAL_MS = 25_000, REVEAL_MS = 7_000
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
  // 第一次平票加赛一轮；再平票则本轮无人出局
  if (leaders.length > 1 && !s.tie) return { ...vote(s, now, leaders), tally }
  const seat = leaders.length === 1 ? leaders[0]! : null
  if (seat === null) return { ...s, phase: 'reveal', out: null, tally, endsAt: now + REVEAL_MS }
  const alive = s.alive.map((a, i) => a && i !== seat)
  const good = alive.filter((a, i) => a && s.roles[i] === 'civilian').length
  const bad = alive.filter((a, i) => a && s.roles[i] !== 'civilian').length
  const winner = bad === 0 ? 'civilian' : bad >= good ? 'undercover' : null
  return { ...s, phase: 'reveal', alive, out: { seat, role: s.roles[seat]! }, tally, winner, endsAt: now + REVEAL_MS }
}

export const engine: GameEngine<UndercoverState, UndercoverAction, UndercoverOptions> = {
  defaultOptions: { blank: false, seconds: 60, theme: '' },
  init(players, seed, options, now) {
    const n = players.length
    const bad: Role[] = n >= 7 ? ['undercover', 'undercover'] : ['undercover']
    if (options.blank && n >= 5) bad.push('blank')
    const roles = shuffle(rngFrom(seed), [...bad, ...Array.from({ length: n - bad.length }, () => 'civilian' as Role)])
    return {
      options: { blank: !!options.blank, seconds: Math.min(180, Math.max(20, Number(options.seconds) || 60)), theme: String(options.theme ?? '').slice(0, 20) },
      phase: 'deal', roles, words: null, mine: null, round: 1, order: [], turn: 0, alive: roles.map(() => true), says: [], votes: roles.map(() => null), tie: null, out: null, tally: [], endsAt: now + DEAL_MS, winner: null,
    }
  },
  active(s) {
    if (s.phase === 'deal') return [0]
    if (s.phase === 'describe') return [speaker(s)!]
    if (s.phase === 'vote') return seatsAlive(s).filter((i) => s.votes[i] === null)
    return []
  },
  validate(s, seat, action, ctx) {
    switch (action?.type) {
      // 由谁的浏览器去要词都行：通常是房主，他掉线时换别人，先到的算数
      case 'words': return s.phase !== 'deal' ? '已经发过词了' : word(action.civilian) && word(action.undercover) && action.civilian !== action.undercover ? null : '词语不合适'
      case 'say': {
        if (s.phase !== 'describe' || speaker(s) !== seat) return '还没轮到你描述'
        if (typeof action.text !== 'string' || !action.text.trim()) return '说点什么吧'
        if (action.text.length > 40) return '一句话就够，最多 40 个字'
        const mine = s.words && (s.roles[seat] === 'undercover' ? s.words.undercover : s.roles[seat] === 'civilian' ? s.words.civilian : '')
        return mine && action.text.includes(mine) ? '描述里不能出现你的词' : null
      }
      case 'vote': {
        if (s.phase !== 'vote' || !s.alive[seat]) return '现在不能投票'
        if (s.votes[seat] !== null) return '你已经投过了'
        if (action.target === -1) return null
        if (!Number.isInteger(action.target) || !candidates(s).includes(action.target)) return '不能投给他'
        return action.target === seat ? '不能投自己' : null
      }
      case 'time': return ctx.now >= s.endsAt - 50 && s.phase !== 'over' ? null : '时间还没到'
      default: return '无法识别的操作'
    }
  },
  reduce(s, seat, action, ctx) {
    const speak = (state: UndercoverState, text: string) => {
      const next = { ...state, says: [...state.says, { round: state.round, seat: speaker(state)!, text }], turn: state.turn + 1, endsAt: ctx.now + state.options.seconds * 1000 }
      return next.turn >= next.order.length ? vote(next, ctx.now, null) : next
    }
    const settle = (state: UndercoverState) => ({ state, events: [{ type: state.phase === 'vote' ? 'tie' : 'out', seat: state.out?.seat ?? null }] })
    switch (action.type) {
      case 'words': return { state: describe({ ...s, words: { civilian: action.civilian.trim(), undercover: action.undercover.trim() } }, ctx.now, ctx.rand), events: [{ type: 'deal' }] }
      case 'say': return { state: speak(s, action.text.trim()), events: [{ type: 'say', seat }] }
      case 'vote': {
        const next = { ...s, votes: s.votes.map((v, i) => (i === seat ? action.target : v)) }
        return seatsAlive(next).every((i) => next.votes[i] !== null) ? settle(count(next, ctx.now)) : { state: next, events: [{ type: 'vote', seat }] }
      }
      case 'time': {
        if (s.phase === 'deal') { const [a, b] = pick(rngFrom(ctx.rand), BUILTIN); return { state: describe({ ...s, words: { civilian: a, undercover: b } }, ctx.now, ctx.rand), events: [{ type: 'deal' }] } }
        if (s.phase === 'describe') return { state: speak(s, '……'), events: [{ type: 'say', seat: speaker(s)! }] }
        if (s.phase === 'vote') return settle(count(s, ctx.now))
        if (s.winner) return { state: { ...s, phase: 'over' }, events: [] }
        return { state: describe({ ...s, round: s.round + 1, out: null }, ctx.now, ctx.rand), events: [{ type: 'round' }] }
      }
    }
  },
  result(s) {
    if (s.phase !== 'over' || !s.words) return null
    const winners = s.roles.flatMap((r, i) => ((r === 'civilian') === (s.winner === 'civilian') ? [i] : []))
    return { winners, reason: `平民词「${s.words.civilian}」，卧底词「${s.words.undercover}」` }
  },
  view(s, seat) {
    const role = seat === null ? null : s.roles[seat]
    const open = s.phase === 'over' || (s.phase === 'reveal' && s.winner !== null)
    return {
      ...s, words: open ? s.words : null,
      mine: !s.words || seat === null ? null : role === 'blank' ? '' : role === 'undercover' ? s.words.undercover : s.words.civilian,
      roles: s.roles.map((r, i) => (open || !s.alive[i] ? r : null)),
      votes: s.phase === 'vote' ? s.votes.map((v, i) => (v === null || i === seat ? v : -2)) : s.votes,
    }
  },
  deadline: (s) => (s.phase === 'over' ? null : { at: s.endsAt, seat: 0, action: { type: 'time' } }),
  // 只在托管时用到
  ai(s) {
    if (s.phase === 'vote') return { type: 'vote', target: -1 }
    if (s.phase === 'describe') return { type: 'say', text: '（暂时离开，先跳过）' }
    return { type: 'words', civilian: BUILTIN[s.says.length % BUILTIN.length]![0], undercover: BUILTIN[s.says.length % BUILTIN.length]![1] }
  },
}
