/** 阿瓦隆引擎：组队 → 同时表决 → 秘密出任务，好人成功三次后由刺客指认梅林。 */
import { rngFrom, shuffle } from '../core/rng'
import type { GameEngine, GameEvent, Seat } from '../core/types'
import { openPicks, pickProblem, revealed, seal, submit, waiting } from '../shared/simultaneous'
import { randomTeam, think } from './ai'
import { campOf, CAMP_NAME, castOf, type Choice, GOAL, MAX_REJECTS, needOf, type Role, ROLE_ORDER, ROLES, sizeOf } from './data'
import { teamProblem, assassinOf, type AvalonAction, type AvalonOptions, type AvalonState, isEvil, ladyOf, lookable, playersOf, sightOf, tallyOf } from './rules'

const LIMITS = [0, 90, 180]
/** 湖中仙女至少几个人才用得上 */
const LADY_MIN = 7
/** 房规可能来自旧房间或别人的浏览器：开关写成布尔值也认，认不出的按默认 */
const choice = (value: unknown): Choice => (value === true || value === 'on' ? 'on' : value === false || value === 'off' ? 'off' : 'auto')
const seated = (s: AvalonState, seat: unknown): seat is Seat => Number.isInteger(seat) && (seat as number) >= 0 && (seat as number) < playersOf(s)

/** 换下一位队长重新组队 */
const regroup = (s: AvalonState, now: number): AvalonState => ({
  ...s, phase: 'team', leader: (s.leader + 1) % playersOf(s), team: [], votes: openPicks(playersOf(s), []), cards: openPicks(playersOf(s), []),
  endsAt: s.options.seconds ? now + s.options.seconds * 1000 : 0,
})
function depart(s: AvalonState, seats: Seat[], auto: boolean): { state: AvalonState; events: GameEvent[] } {
  const team = [...seats].sort((a, b) => a - b)
  return { state: { ...s, phase: 'vote', team, votes: openPicks(playersOf(s)), endsAt: 0 }, events: [{ type: 'team', leader: s.leader, team, auto }] }
}

/** 所有人都投完：同时翻开，过半同意才出发，平票算反对 */
function tally(s: AvalonState, now: number, events: GameEvent[]): AvalonState {
  const votes = s.votes.value.map((v) => v === true), yes = votes.filter(Boolean).length, passed = yes * 2 > votes.length
  // 通过一次就清零，否决计数只算连续的
  const rejects = passed ? 0 : s.rejects + 1
  events.push({ type: 'ballot', votes, passed, yes, no: votes.length - yes, rejects, round: s.round, leader: s.leader, team: s.team })
  const next: AvalonState = { ...s, rejects, votes: openPicks(votes.length, []), log: [...s.log, { round: s.round, nth: s.rejects, leader: s.leader, team: s.team, votes, passed, fails: null }] }
  if (passed) return { ...next, phase: 'quest', cards: openPicks(votes.length, s.team) }
  if (rejects < MAX_REJECTS) return regroup(next, now)
  events.push({ type: 'over', winner: 'evil' })
  return { ...next, phase: 'over', team: [], winner: 'evil', cause: 'rejects' }
}

/** 任务牌交齐：只公布几张失败。翻牌顺序另外随机，和座位无关；交上来的牌随即丢弃 */
function resolve(s: AvalonState, ctx: { rand: number; now: number }, events: GameEvent[]): AvalonState {
  const n = playersOf(s), need = needOf(n, s.round), fails = s.team.filter((seat) => s.cards.value[seat] === false).length, ok = fails < need
  const order = shuffle(rngFrom(ctx.rand), s.team.map((_, i) => i >= fails))
  const next: AvalonState = { ...s, cards: openPicks(n, []), log: s.log.map((p, i) => (i === s.log.length - 1 ? { ...p, fails } : p)) }
  events.push({ type: 'quest', round: s.round, team: s.team, order, fails, need, ok })
  const score = tallyOf(next)
  if (score.evil >= GOAL) {
    events.push({ type: 'over', winner: 'evil' })
    return { ...next, phase: 'over', team: [], winner: 'evil', cause: 'quests' }
  }
  if (score.good >= GOAL) return { ...next, phase: 'stab', team: [] }
  const later = { ...next, round: s.round + 1 }
  // 第 2、3、4 次任务之后先由湖中仙女查一个人，再换队长
  return s.lady && s.round >= 1 && s.round <= 3 ? { ...later, phase: 'lady', team: [] } : regroup(later, ctx.now)
}

export const engine: GameEngine<AvalonState, AvalonAction, AvalonOptions> = {
  defaultOptions: { percival: 'auto', mordred: 'auto', oberon: 'auto', seconds: 0, lady: false },
  init(players, seed, raw, now) {
    const n = players.length, rng = rngFrom(seed)
    const options: AvalonOptions = { percival: choice(raw?.percival), mordred: choice(raw?.mordred), oberon: choice(raw?.oberon), seconds: LIMITS.includes(Number(raw?.seconds)) ? Number(raw.seconds) : 0, lady: raw?.lady === true && n >= LADY_MIN }
    if (raw?.extVersion === 1 && raw.xMixedTeam === true) options.xMixedTeam = true
    if (raw?.extVersion === 1 && raw.xReviseTeam === true) options.xReviseTeam = true
    const { good, evil, cut } = castOf(n, options), all: Role[] = [...good, ...evil]
    const roles = shuffle(rng, all), leader = Math.floor(rng() * n)
    return {
      options, names: players.map((p) => p.name), viewer: null, phase: 'team',
      cast: ROLE_ORDER.flatMap((role) => all.filter((r) => r === role)), cut, roles, marks: players.map(() => null),
      round: 0, rejects: 0, leader, team: [], votes: openPicks(n, []), cards: openPicks(n, []), log: [],
      endsAt: options.seconds ? now + options.seconds * 1000 : 0, stab: null, winner: null, cause: null,
      // 先由第一任队长的上一座拿着
      lady: options.lady ? { held: [(leader + n - 1) % n], looks: [] } : null,
    }
  },
  active(s) {
    if (s.phase === 'team') return [s.leader]
    if (s.phase === 'vote') return waiting(s.votes)
    if (s.phase === 'quest') return waiting(s.cards)
    if (s.phase === 'lady') return [ladyOf(s)!]
    return s.phase === 'stab' ? [assassinOf(s)] : []
  },
  validate(s, seat, action, ctx) {
    if (s.phase === 'over') return '对局已经结束'
    if (!seated(s, seat)) return '你不在这局里'
    if (!action || typeof action !== 'object') return '动作格式不正确'
    switch (action.type) {
      case 'team': {
        if (s.phase !== 'team') return '现在不是组队的时候'
        if (s.leader !== seat) return '这一次不是你当队长'
        const size = sizeOf(playersOf(s), s.round), seats: unknown = action.seats
        if (!Array.isArray(seats) || seats.length !== size) return `这一轮要派 ${size} 个人`
        if (!seats.every((x) => seated(s, x))) return '队伍里有不在场的人'
        return new Set(seats).size === size ? teamProblem(s, seats) : '同一个人不能选两次'
      }
      case 'vote':
        if (s.phase !== 'vote') return '现在不是表决的时候'
        if (typeof action.ok !== 'boolean') return '请选择同意或反对'
        return s.votes.done[seat] ? '你已经投过了，等其他人' : null
      case 'card': {
        if (s.phase !== 'quest') return '现在没有任务要执行'
        const why = pickProblem(s.cards, seat)
        if (why) return s.team.includes(seat) ? '你已经交过任务牌了' : '你不在这次的队伍里'
        if (typeof action.ok !== 'boolean') return '请选择成功或失败'
        return action.ok || isEvil(s.roles[seat]) ? null : '好人只能出成功'
      }
      case 'look':
        if (s.phase !== 'lady') return '现在不是用湖中仙女的时候'
        if (ladyOf(s) !== seat) return '湖中仙女不在你手里'
        if (!seated(s, action.seat)) return '没有这个人'
        if (action.seat === seat) return '不能查自己'
        return lookable(s).includes(action.seat) ? null : '他拿过湖中仙女，不能再查'
      case 'stab': {
        if (s.phase !== 'stab') return '还没到刺杀的时候'
        if (s.roles[seat] !== 'assassin') return '只有刺客能指认'
        if (!seated(s, action.seat)) return '没有这个人'
        if (action.seat === seat) return '不能指认自己'
        // 只挡刺客认识的同伙。奥伯伦照样能选：挡下来就等于告诉刺客他是谁
        return sightOf(s.roles, seat)[action.seat] === 'ally' ? '他是你的同伙，不会是梅林' : null
      }
      case 'time':
        if (s.phase !== 'team' || !s.options.seconds || s.leader !== seat) return '现在没有限时'
        return ctx.now >= s.endsAt - 50 ? null : '时间还没到'
      default: return '没有这个动作'
    }
  },
  reduce(s, seat, action, ctx) {
    const events: GameEvent[] = []
    switch (action.type) {
      case 'team': return depart(s, action.seats, false)
      case 'time': return depart(s, s.options.xMixedTeam || s.options.xReviseTeam ? randomTeam(s, rngFrom(ctx.rand)) : shuffle(rngFrom(ctx.rand), s.roles.map((_, i) => i)).slice(0, sizeOf(playersOf(s), s.round)), true)
      case 'vote': {
        const next = { ...s, votes: submit(s.votes, seat, action.ok) }
        events.push({ type: 'vote', seat })
        return { state: revealed(next.votes) ? tally(next, ctx.now, events) : next, events }
      }
      case 'card': {
        const next = { ...s, cards: submit(s.cards, seat, action.ok) }
        events.push({ type: 'card', seat })
        return { state: revealed(next.cards) ? resolve(next, ctx, events) : next, events }
      }
      case 'look': {
        const { held, looks } = s.lady!, camp = campOf(s.roles[action.seat]!)
        events.push({ type: 'look', seat, target: action.seat })
        return { state: regroup({ ...s, lady: { held: [...held, action.seat], looks: [...looks, { after: s.round, by: seat, seat: action.seat, camp }] } }, ctx.now), events }
      }
      case 'stab': {
        const hit = s.roles[action.seat] === 'merlin', winner = hit ? 'evil' : 'good'
        events.push({ type: 'stab', seat, target: action.seat, hit }, { type: 'over', winner })
        return { state: { ...s, phase: 'over', stab: { seat, target: action.seat, hit }, winner, cause: 'stab' }, events }
      }
    }
  },
  result(s) {
    if (s.phase !== 'over' || !s.winner) return null
    const { good, evil } = tallyOf(s), name = (seat: Seat) => s.names[seat] ?? `${seat + 1} 号`
    const win = `${CAMP_NAME[s.winner]}获胜`
    const how = s.cause === 'rejects' ? `第 ${s.round + 1} 轮连续 ${MAX_REJECTS} 次组队被否决，${win}`
      : s.stab ? `任务 ${good} 比 ${evil}，刺客指认${name(s.stab.target)}，${s.stab.hit ? '正是梅林' : '认错了人'}，${win}` : `任务 ${good} 比 ${evil}，${win}`
    const who = (role: Role) => s.roles.flatMap((r, i) => (r === role ? [`${ROLES[role].name}是${name(i)}`] : []))
    const named = ROLE_ORDER.filter((role) => role !== 'loyal').flatMap(who)
    // 整个阵营一起赢；不给分数，外壳就只按胜负排
    return { winners: s.roles.flatMap((r, i) => (r && campOf(r) === s.winner ? [i] : [])), reason: `${how}。${named.join('，')}。` }
  },
  view(s, seat) {
    const late = s.phase === 'stab', open = s.phase === 'over'
    return {
      ...s, viewer: seat ?? -1,
      // 刺杀时刺客亮明身份，这是规则允许的
      roles: s.roles.map((role, i) => (open || i === seat || (late && role === 'assassin') ? role : null)),
      marks: seat === null ? s.marks : sightOf(s.roles, seat, open),
      votes: seal(s.votes, seat), cards: seal(s.cards, seat),
      lady: s.lady ? { ...s.lady, looks: s.lady.looks.map((l) => ({ ...l, camp: open || l.by === seat ? l.camp : null })) } : null,
    }
  },
  // 事件只写「谁选好了」和已经翻开的结果；仍然挡一道，防止以后有人往里加秘密
  viewEvents: (events) => events.map((e) => (e.type === 'vote' || e.type === 'card' ? { type: e.type, seat: e.seat } : e.type === 'look' ? { type: e.type, seat: e.seat, target: e.target } : e)),
  ai: think,
  deadline: (s) => (s.phase === 'team' && s.options.seconds ? { at: s.endsAt, seat: s.leader, action: { type: 'time' } } : null),
}
