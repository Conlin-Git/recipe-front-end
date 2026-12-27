import { shuffle, pick } from '../core/rng'
import { range, start, round, finish, move, type Round, type Rng } from '../shared/round'
type Role = '狼人' | '预言家' | '守卫' | '村民' | '未知'
export interface State extends Round {
  roles: Role[]
  alive: boolean[]
  phase: 'night' | 'talk' | 'vote'
  day: number
  votes: number[]
  suspicion: number[]
  history: string[]
  seen: number[][]
  guarded: number
  first?: number
  defenseMin?: number
  defending?: boolean
}
export const living = (s: State) => range(s.alive.length).filter((i) => s.alive[i])
export function targets(s: State, p: number) {
  if (s.phase !== 'night') return living(s).filter((i) => i !== p)
  const role = s.roles[p]
  return living(s).filter((i) =>
    role === '狼人' ? s.roles[i] !== '狼人' : role === '守卫' ? i !== s.guarded : role === '预言家' ? i !== p : false,
  )
}
export const nextLiving = (s: State, after: number) => living(s).find(i => i > after) ?? living(s)[0]!
export function nextSpeaker(s: State) {
  if (s.defending || s.phase !== 'talk') return null
  const next = nextLiving(s, s.turn)
  return next === (s.first ?? living(s)[0]) ? null : next
}
export const accusedBy = (s: State, seat: number) => s.suspicion.filter(i => i === seat).length
function plurality(votes: number[], rng: Rng, tie: boolean) {
  const counts = votes.map((_, i) => votes.filter((x) => x === i).length)
  const high = Math.max(...counts),
    tied = range(counts.length).filter((i) => counts[i] === high)
  return !high || (tie && tied.length > 1) ? -1 : pick(rng, tied)
}
function resolve(s: State, rng: Rng) {
  const night = s.phase === 'night'
  let out = -1
  if (night) {
    const guard = s.roles.indexOf('守卫'),
      seer = s.roles.indexOf('预言家')
    s.guarded = s.votes[guard] ?? -1
    const target = s.votes[seer] ?? -1
    if (target >= 0) s.seen[seer]![target] = s.roles[target] === '狼人' ? 1 : 0
    const victim = plurality(
      s.votes.map((v, i) => (s.roles[i] === '狼人' ? v : -1)),
      rng,
      false,
    )
    if (victim !== s.guarded) out = victim
    s.news = out < 0 ? '昨夜平安' : out + 1 + ' 号昨夜离场'
  } else {
    out = plurality(s.votes, rng, true)
    s.news = out < 0 ? '平票，无人出局' : out + 1 + ' 号被投票放逐'
    s.history.push('投票 ' + s.votes.flatMap((v, i) => (v >= 0 ? [i + 1 + '→' + (v + 1)] : [])).join('  '))
  }
  if (out >= 0) s.alive[out] = false
  s.history.push('第 ' + s.day + (night ? ' 夜 ' : ' 天 ') + s.news)
  const live = living(s),
    wolves = live.filter((i) => s.roles[i] === '狼人').length
  if (!wolves || wolves * 2 >= live.length || (!night && s.day >= 10)) {
    const winners = range(s.roles.length).filter((i) => (s.roles[i] === '狼人') === !!wolves)
    s.scores = s.scores.map((_, i) => (winners.includes(i) ? 1 : 0))
    return finish(
      s,
      !wolves
        ? '狼人全部出局，村庄获胜'
        : wolves * 2 >= live.length
          ? '狼人数达到半数，狼人获胜'
          : '十天未能找齐狼人，狼人获胜',
      winners,
    )
  }
  s.votes.fill(-1)
  if (night) {
    s.phase = 'talk'
    s.suspicion.fill(-1)
    if (s.first !== undefined) s.first = s.first < 0 ? pick(rng, live) : nextLiving(s, s.first)
    s.turn = s.first ?? live[0]!
  } else {
    s.day++
    s.phase = 'night'
  }
}
const game = round<State>({
  setup(n, rng, options) {
    const roles: Role[] = range(n).map((i) =>
      i === 0 ? '预言家' : i === 1 ? '守卫' : i < (n >= 9 ? 5 : 4) ? '狼人' : '村民',
    )
    return {
      ...start(n, '夜幕降临，请私下确认身份'),
      roles: shuffle(rng, roles),
      day: 1,
      phase: 'night',
      alive: roles.map(() => true),
      votes: range(n).fill(-1),
      suspicion: range(n).fill(-1),
      history: [],
      seen: roles.map(() => range(n).fill(-1)),
      guarded: -1,
      ...(options.extVersion === 1 && options.xFirstSpeaker === true ? { first: -1 } : {}),
      ...(options.extVersion === 1 && (options.xDefense === 2 || options.xDefense === 3) ? { defenseMin: options.xDefense, defending: false } : {}),
    }
  },
  active: (s) => (s.phase === 'talk' ? [s.turn] : living(s).filter((i) => s.votes[i] === -1)),
  moves(s, p) {
    const moves = targets(s, p).map((i) => move(s.phase, i))
    if (s.phase === 'talk' || !moves.length) moves.push(move(s.phase, -2))
    return moves
  },
  view(s, p) {
    const wolf = p !== null && s.roles[p] === '狼人'
    return {
      ...s,
      roles: s.roles.map((r, i) => (s.end || i === p || (wolf && r === '狼人') ? r : '未知')),
      seen: s.seen.map((row, i) => (i === p ? row : [])),
      guarded: p !== null && s.roles[p] === '守卫' ? s.guarded : -1,
      votes: s.votes.map((v, i) => (i === p || v === -1 ? v : -3)),
    }
  },
  score: (s, i) => (s.end ? s.scores[i]! : s.alive[i] ? '在场' : '离场'),
  apply(s, p, a, rng) {
    if (s.phase === 'talk') {
      const skip = s.defending && a.at < 0
      if (!skip) s.suspicion[p] = a.at
      s.news = p + 1 + ' 号' + (skip ? '跳过自辩' : a.at < 0 ? '暂不指认' : '怀疑 ' + (a.at + 1) + ' 号')
      s.history.push(s.news)
      const after = nextSpeaker(s)
      if (after !== null) s.turn = after
      else {
        const who = !s.defending && s.defenseMin ? plurality(s.suspicion, rng, true) : -1
        if (who >= 0 && s.defenseMin && accusedBy(s, who) >= s.defenseMin) {
          s.defending = true
          s.turn = who
        } else {
          if (s.defending) s.defending = false
          s.phase = 'vote'
        }
      }
      return
    }
    s.votes[p] = a.at
    if (living(s).every((i) => s.votes[i] !== -1)) resolve(s, rng)
  },
  rate(s, p, a) {
    const i = a.at
    if (i < 0) return -2
    if (s.phase === 'night') return s.roles[p] === '预言家' && s.seen[p]![i] !== -1 ? -4 : 0
    if (s.roles[p] === '狼人' && s.roles[i] === '狼人') return -9
    if (s.seen[p]![i] === 1) return 12
    if (s.seen[p]![i] === 0) return -5
    return s.suspicion.filter((x) => x === i).length * 0.75 + (s.suspicion[p] === i ? 1 : 0)
  },
})

export const engine: typeof game = {
  ...game,
  ai: (s, p, level, rng) => s.defending ? move('talk', -2) : game.ai(s, p, level, rng),
}
