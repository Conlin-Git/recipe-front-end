/**
 * 阿瓦隆 AI：没有语言，全靠行为博弈。只看自己座位的视角。
 * 轻松：不推理，只记得谁参加过失败的任务；普通：主要看任务结果，投票和提案只信四成；
 * 大师：投票、提案、任务结果全看，梅林和坏人都会伪装成不知情的好人。
 * 拿着湖中仙女时：好人查最拿不准的人，坏人尽量把它留在自己人手里；查到的结果之后都用得上。
 */
import { pick } from '../core/rng'
import type { Difficulty, Seat } from '../core/types'
import { approval, type Belief, bestFor, bits, has, maskOf, read, type Reading, subsets, willing } from './belief'
import { GOAL, needOf, type Role, sizeOf } from './data'
import { teamProblem, type AvalonAction, type AvalonState, checkedBy, isEvil, lookable, playersOf, questsOf, tallyOf } from './rules'

type Rng = () => number
const seatsIn = (mask: number, n: number): Seat[] => Array.from({ length: n }, (_, i) => i).filter((i) => has(mask, i))
/** 按分数挑，heat 越小越只认最高分 */
function choose<T>(rng: Rng, list: T[], score: (x: T) => number, heat: number): T {
  const scores = list.map(score), top = Math.max(...scores), weights = scores.map((v) => Math.exp((v - top) / heat))
  let at = rng() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < list.length; i++) { at -= weights[i]!; if (at <= 0) return list[i]! }
  return list[scores.indexOf(top)]!
}
const mix = (a: number, b: number, share: number) => a * (1 - share) + b * share

interface Mind {
  s: AvalonState
  me: Seat
  role: Role
  n: number
  size: number
  need: number
  good: number
  evil: number
  level: Difficulty
  rng: Rng
}

// ---------------- 坏人 ----------------

/** 我用湖中仙女查出来的坏人 */
const caught = (m: Mind) => checkedBy(m.s, m.me).flatMap((camp, i) => (camp === 'evil' ? [i] : []))
/** 我知道的坏人，包括自己 */
const gang = (m: Mind) => maskOf([m.me, ...m.s.marks.flatMap((mark, i) => (mark === 'ally' ? [i] : [])), ...caught(m)])

/** 在旁观者眼里，各支队伍有多少好人愿意放行 */
function welcome(m: Mind, open: Belief, crew: number): (team: number) => number {
  const judges = seatsIn(~crew, m.n).map((seat) => ({ seat, best: bestFor(open, seat, m.size, m.need) }))
  return (team) => judges.reduce((sum, { seat, best }) => sum + willing(best > 0 ? open.clean(team, m.need, seat) / best : 1, m.s.round, m.s.rejects), 0) / judges.length
}
export function legalTeams(s: AvalonState) {
  const n = playersOf(s)
  return subsets(n, sizeOf(n, s.round)).filter(mask => !teamProblem(s, seatsIn(mask, n)))
}
export const randomTeam = (s: AvalonState, rng: Rng) => seatsIn(pick(rng, legalTeams(s)), playersOf(s))
function evilTeam(m: Mind, r: Reading): Seat[] {
  const crew = gang(m), all = legalTeams(m.s)
  const loaded = all.filter((t) => bits(t & crew) >= m.need), options = loaded.length ? loaded : all.filter((t) => has(t, m.me))
  if (m.level === 'easy') { const own = options.filter((t) => has(t, m.me)); return seatsIn(pick(m.rng, own.length ? own : options), m.n) }
  const liked = welcome(m, r.open, crew)
  // 混进去的人正好够用，其余挑大家都信得过的；多带一个同伙就多一分一起暴露的风险
  const team = choose(m.rng, options, (t) => liked(t) + (has(t, m.me) ? 0.12 : 0) - 0.22 * Math.max(0, bits(t & crew) - m.need), m.level === 'hard' ? 0.03 : 0.12)
  return seatsIn(team, m.n)
}
function evilVote(m: Mind, r: Reading): boolean {
  const { s, rng } = m, crew = gang(m), team = maskOf(s.team), loaded = bits(team & crew) >= m.need
  if (m.level === 'easy') return s.rejects >= 4 ? rng() < 0.7 : loaded ? rng() < 0.85 : rng() < 0.35
  // 装成好人时会怎么投
  const cover = approval(r.open, m.me, team, m.size, m.need, s.round, s.rejects)
  if (s.rejects >= 4) return m.good === GOAL - 1 && !loaded ? rng() < 0.5 : true
  const crucial = loaded ? m.evil === GOAL - 1 : m.good === GOAL - 1
  return rng() < mix(cover, loaded ? 0.95 : 0.08, crucial ? 0.92 : m.level === 'hard' ? 0.3 : 0.75)
}
function evilCard(m: Mind, r: Reading): boolean {
  const { s, rng } = m, inside = seatsIn(gang(m) & maskOf(s.team), m.n), k = inside.length
  // 差一次就赢，或者再让他们成功一次就要靠刺杀了：不能再藏
  const last = m.evil === GOAL - 1 || m.good === GOAL - 1
  if (m.level === 'easy') return rng() < 0.45
  if (k < m.need) return !(last && s.cast.includes('oberon') && rng() < 0.5)
  // 队里不止一个同伙时不能都出失败。没法商量，就约定俗成：大家眼里最不可疑的那个动手
  const doubt = r.open.suspicion(), order = [...inside].sort((a, b) => doubt[a]! - doubt[b]! || a - b), turn = order.indexOf(m.me) < m.need
  if (!turn) return !(last && rng() < 0.2)
  if (last) return false
  const hide = s.round === 0 ? 0.5 : s.round === 1 && m.evil === 0 ? 0.12 : 0.06
  return rng() < (m.level === 'hard' ? hide : 0.25)
}
function stab(m: Mind): Seat {
  const { s, rng } = m, crew = gang(m), rest = s.roles.flatMap((_, i) => (has(crew, i) ? [] : [i]))
  if (m.level === 'easy') return pick(rng, rest)
  if (m.level === 'normal') {
    // 数一数谁的票最准
    const hits = rest.map((seat) => s.log.reduce((sum, p) => sum + (p.votes[seat] === bits(maskOf(p.team) & crew) < needOf(m.n, p.round) ? 1 : -1), 0))
    return choose(rng, rest, (seat) => hits[rest.indexOf(seat)]!, 2.2)
  }
  // 有奥伯伦时刺客少认识一个坏人：把他可能是谁逐一代入，按各自的可能性合起来算谁最像梅林
  const { mine } = read(s, { seat: m.me, role: m.role }, 1), like = s.roles.map(() => 0)
  mine.sets.forEach((set, i) => {
    const { insight } = read(s, null, 1, set), odds = rest.map((seat) => (has(set, seat) ? 0 : Math.exp(insight[seat]!))), all = odds.reduce((a, b) => a + b, 0)
    rest.forEach((seat, k) => { like[seat]! += (mine.weights[i]! * odds[k]!) / all })
  })
  return choose(rng, rest, (seat) => Math.log(like[seat]!), 0.25)
}

// ---------------- 好人 ----------------

/** 参加过失败任务的人，不算自己 */
const failures = (m: Mind) => questsOf(m.s).reduce((mask, q) => (q.ok ? mask : mask | maskOf(q.team)), 0) & ~(1 << m.me)

function goodTeam(m: Mind, r: Reading): Seat[] {
  const { rng } = m, all = legalTeams(m.s)
  if (m.level === 'easy') {
    // 带上自己，尽量不带搞砸过任务的；知道是坏人的不带
    const known = maskOf([...m.s.marks.flatMap((mark, i) => (mark === 'evil' ? [i] : [])), ...caught(m)]), blamed = failures(m)
    const options = all.filter((t) => has(t, m.me) && !(t & known))
    return seatsIn(choose(rng, options.length ? options : all, (t) => -bits(t & blamed), 0.7), m.n)
  }
  const wise = m.role === 'merlin'
  return seatsIn(choose(rng, all, (t) => {
    const sure = r.mine.clean(t, m.need), looks = r.open.clean(t, m.need, m.me)
    // 梅林挑真正干净的队伍，但优先挑旁人也觉得合理的
    return Math.log(sure + 0.02) + (wise ? 1.5 : 0.15) * Math.log(looks + 0.02)
  }, m.level === 'hard' ? 0.06 : 0.25), m.n)
}
function goodVote(m: Mind, r: Reading): boolean {
  const { s, rng, me } = m, team = maskOf(s.team)
  if (s.rejects >= 4) return true
  const known = s.marks.some((mark, i) => mark === 'evil' && has(team, i)) || caught(m).some((i) => has(team, i))
  if (m.level === 'easy') return known ? rng() < 0.08 : rng() < (has(team, me) ? 0.9 : 0.65) - 0.3 * bits(team & failures(m))
  const own = approval(r.mine, me, team, m.size, m.need, s.round, s.rejects)
  if (m.role !== 'merlin') return rng() < own
  const plain = approval(r.open, me, team, m.size, m.need, s.round, s.rejects)
  // 梅林：输赢攸关时跟着真相走，平时掺一点「不知情」的样子
  const crucial = m.evil === GOAL - 1 || (m.good === GOAL - 1 && s.rejects >= 2)
  return rng() < mix(plain, own, m.level === 'normal' ? 0.92 : crucial ? 1 : s.round === 0 ? 0.1 : 0.2)
}

/** 湖中仙女查谁 */
function look(m: Mind, r: Reading): Seat {
  const { rng, level } = m, rest = lookable(m.s)
  if (level === 'easy') return pick(rng, rest)
  const unsure = (b: Belief) => b.suspicion().map((p) => 4 * p * (1 - p)), open = unsure(r.open)
  if (isEvil(m.role)) {
    // 交给还没露馅的同伙，好人就少查一次；没有同伙可交，就装成好人去查大家拿不准的
    const crew = gang(m), doubt = r.open.suspicion()
    return choose(rng, rest, (seat) => (has(crew, seat) ? 1.4 - doubt[seat]! : 0.5 * open[seat]!), level === 'hard' ? 0.1 : 0.2)
  }
  // 梅林心里大多有数，剩下的就看旁人觉得谁可疑，不会显得早就知道
  const mine = unsure(r.mine)
  return choose(rng, rest, (seat) => mine[seat]! + 0.3 * open[seat]!, level === 'hard' ? 0.05 : 0.2)
}

export function think(s: AvalonState, seat: Seat, level: Difficulty, rng: Rng): AvalonAction {
  const n = playersOf(s), role = s.roles[seat] ?? 'loyal', { good, evil } = tallyOf(s)
  const m: Mind = { s, me: seat, role, n, size: sizeOf(n, s.round), need: needOf(n, s.round), good, evil, level, rng }
  const bad = isEvil(role)
  if (s.phase === 'stab') return { type: 'stab', seat: stab(m) }
  if (s.phase === 'quest' && !bad) return { type: 'card', ok: true }
  const r = read(s, { seat, role }, level === 'hard' ? 1 : level === 'normal' ? 0.4 : 0)
  if (s.phase === 'lady') return { type: 'look', seat: look(m, r) }
  if (s.phase === 'quest') return { type: 'card', ok: evilCard(m, r) }
  if (s.phase === 'vote') return { type: 'vote', ok: bad ? evilVote(m, r) : goodVote(m, r) }
  return { type: 'team', seats: bad ? evilTeam(m, r) : goodTeam(m, r) }
}
