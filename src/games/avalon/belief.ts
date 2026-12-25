/**
 * 从公开历史推断谁是坏人。
 * 把「坏人是哪几个」的每一种可能都列出来（最多 210 种），用每次提案、投票、任务结果逐步更新各自的概率。
 * 同一套推断有两种用法：只看公开信息的「旁观者」看法，以及加上自己夜晚视野的看法。
 */
import type { Seat } from '../core/types'
import { evilOf, needOf, type Role, sizeOf } from './data'
import { type AvalonState, checkedBy, isEvil, playersOf, type Proposal } from './rules'

export const bits = (x: number) => { let n = 0; for (; x; x &= x - 1) n++; return n }
export const maskOf = (seats: readonly Seat[]) => seats.reduce((m, seat) => m | (1 << seat), 0)
export const has = (mask: number, seat: Seat) => (mask >> seat) & 1

const cache = new Map<string, number[]>()
/** n 个座位里选 k 个的所有组合，用位表示 */
export function subsets(n: number, k: number): number[] {
  const key = `${n}-${k}`, known = cache.get(key)
  if (known) return known
  const list: number[] = []
  for (let m = 0; m < 1 << n; m++) if (bits(m) === k) list.push(m)
  cache.set(key, list)
  return list
}
const normalize = (w: number[]) => { const sum = w.reduce((a, b) => a + b, 0); return sum > 0 ? w.map((x) => x / sum) : w.map(() => 1 / w.length) }
export const sigmoid = (x: number) => 1 / (1 + Math.exp(-x))

/** 队伍里有 k 个坏人时，翻出 f 张失败的可能性 */
export function failChance(k: number, f: number, need: number, round: number): number {
  if (f > k) return 0
  if (!k) return 1
  // 第一轮、或者凑不够张数时，坏人常常先藏着
  const hide = k < need ? 0.75 : round === 0 ? 0.35 : 0.1
  if (!f) return hide
  const ideal = Math.min(k, need)
  let sum = 0
  for (let i = 1; i <= k; i++) sum += 0.25 ** Math.abs(i - ideal)
  return ((1 - hide) * 0.25 ** Math.abs(f - ideal)) / sum
}

/** 一群假设加上各自的概率 */
export class Belief {
  readonly n: number
  readonly sets: number[]
  weights: number[]
  constructor(n: number, sets: number[]) {
    this.n = n
    this.sets = sets
    this.weights = sets.map(() => 1 / Math.max(1, sets.length))
  }
  update(factor: (set: number) => number) { this.weights = normalize(this.weights.map((w, i) => w * factor(this.sets[i]!))) }
  /** 队伍出发后任务能成功的概率；given 指定时先假设那个人是好人 */
  clean(team: number, need: number, given = -1): number {
    let good = 0, all = 0
    for (let i = 0; i < this.sets.length; i++) {
      const set = this.sets[i]!
      if (given >= 0 && has(set, given)) continue
      all += this.weights[i]!
      if (bits(set & team) < need) good += this.weights[i]!
    }
    return all > 0 ? good / all : 0
  }
  /** 每个人是坏人的概率 */
  suspicion(given = -1): number[] {
    const out = Array.from({ length: this.n }, () => 0)
    let all = 0
    this.sets.forEach((set, i) => {
      if (given >= 0 && has(set, given)) return
      all += this.weights[i]!
      for (let seat = 0; seat < this.n; seat++) if (has(set, seat)) out[seat]! += this.weights[i]!
    })
    return all > 0 ? out.map((x) => x / all) : out
  }
  /** 照现在的看法，最干净的 size 人队伍 */
  safest(size: number, given = -1): number {
    const order = this.suspicion(given).map((p, seat) => ({ p: seat === given ? -1 : p, seat })).sort((a, b) => a.p - b.p || a.seat - b.seat)
    return maskOf(order.slice(0, size).map((x) => x.seat))
  }
}

/** 一个没有内幕的好人会不会同意这支队伍：和他心里最好的队伍比，差得不多就放行。越接近五次否决越宽松 */
const BAR = [[0.3, 0.25, 0.2, 0.15], [0.74, 0.66, 0.56, 0.42]] as const
export const willing = (rate: number, round: number, nth: number) => (nth >= 4 ? 0.98 : 0.03 + 0.94 * sigmoid((rate - BAR[round ? 1 : 0]![nth]!) * 9))
/** 在 seat 眼里，最好的队伍能成功的概率 */
export const bestFor = (belief: Belief, seat: Seat, size: number, need: number) => belief.clean(belief.safest(size, seat), need, seat)
export function approval(belief: Belief, seat: Seat, team: number, size: number, need: number, round: number, nth: number): number {
  const best = bestFor(belief, seat, size, need)
  return willing(best > 0 ? belief.clean(team, need, seat) / best : 1, round, nth)
}
/** 知道内幕的好人（梅林）的投票：基本跟着真相走，但会留点余地 */
const informed = (clean: boolean, nth: number) => (nth >= 4 ? 0.97 : clean ? 0.85 : 0.15)
/** 坏人的投票：有同伙在队里就放行，没有就掺着反对 */
const corrupt = (loaded: boolean, nth: number) => (nth >= 4 ? 0.9 : loaded ? 0.85 : 0.35)

export interface Reading {
  /** 只看公开信息的看法 */
  open: Belief
  /** 加上我自己知道的事 */
  mine: Belief
  /** 每个人的行为有多像「知道内幕」，越大越像梅林（对数似然比）。要传入真实的坏人名单才会算，只有刺杀时用 */
  insight: number[]
}
interface Private { seat: Seat; role: Role }

/** 按我知道的身份排除不可能的假设 */
function possible(s: AvalonState, me: Private | null): number[] {
  const all = subsets(playersOf(s), evilOf(playersOf(s)))
  if (!me) return all
  const mine = isEvil(me.role), known = s.roles.map((role) => (role ? isEvil(role) : null))
  const evil = maskOf(s.marks.flatMap((m, i) => (m === 'evil' || m === 'ally' ? [i] : [])))
  const pair = maskOf(s.marks.flatMap((m, i) => (m === 'merlin' ? [i] : [])))
  const checked = checkedBy(s, me.seat)
  return all.filter((set) => {
    if (checked.some((camp, i) => camp !== null && !!has(set, i) !== (camp === 'evil'))) return false
    if (!!has(set, me.seat) !== mine || (set & evil) !== evil) return false
    if (known.some((k, i) => k !== null && !!has(set, i) !== k)) return false
    return !pair || bits(set & pair) === 1
  })
}

/** 把整局公开历史读一遍。truth 是已知的全部坏人，用来算 insight。trust 是对投票和提案的重视程度：0 只看任务结果，1 全看 */
export function read(s: AvalonState, me: Private | null, trust: number, truth: number | null = null): Reading {
  const n = playersOf(s), good = n - evilOf(n)
  const open = new Belief(n, possible(s, null)), mine = me ? new Belief(n, possible(s, me)) : open
  const pair = me?.role === 'percival' ? s.marks.flatMap((m, i) => (m === 'merlin' ? [i] : [])) : []
  const insight = Array.from({ length: n }, () => 0)
  const both = (skip: Seat, raw: (set: number, wise: Seat) => number) => {
    const factor = trust === 1 ? raw : (set: number, wise: Seat) => raw(set, wise) ** trust
    open.update((set) => factor(set, -1))
    // 自己做的事不能当成新证据；派西维尔还知道两人里好的那个就是梅林
    if (mine !== open && skip !== me!.seat) mine.update((set) => factor(set, pair.find((seat) => !has(set, seat)) ?? -1))
  }
  const visit = (p: Pick<Proposal, 'round' | 'nth' | 'leader' | 'team'> & { votes: boolean[] | null; fails: number | null }) => {
    const team = maskOf(p.team), size = sizeOf(n, p.round), need = needOf(n, p.round)
    if (trust) {
      const guess = open.clean(team, need, p.leader)
      if (truth !== null && !has(truth, p.leader)) insight[p.leader]! += 0.8 * Math.log(bits(team & truth) < need ? 0.88 / Math.max(0.12, guess) : 0.12 / Math.max(0.12, 1 - guess))
      both(p.leader, (set, wise) => {
        const k = bits(set & team)
        if (has(set, p.leader)) return k >= need ? 1 : 0.55
        return p.leader === wise ? (k < need ? 1 : 0.2) : k < need ? 1 : 0.86
      })
      if (p.votes) {
        // 先按投票前的看法算出每个人的预期，再一起更新：大家是同时投的
        const expected = p.votes.map((_, seat) => approval(open, seat, team, size, need, p.round, p.nth))
        p.votes.forEach((ok, seat) => {
          const of = (yes: number) => (ok ? yes : 1 - yes), plain = expected[seat]!
          if (truth !== null && !has(truth, seat)) insight[seat]! += Math.log(of(informed(bits(team & truth) < need, p.nth)) / of(plain))
          both(seat, (set, wise) => {
            const clean = bits(set & team) < need
            if (has(set, seat)) return of(0.5 * corrupt(!clean, p.nth) + 0.5 * plain)
            if (seat === wise) return of(0.7 * informed(clean, p.nth) + 0.3 * plain)
            // 不知道谁是梅林，每个好人都有一点可能是
            const share = wise < 0 ? 1 / good : 0
            return of(share * informed(clean, p.nth) + (1 - share) * plain)
          })
        })
      }
    }
    if (p.fails !== null) {
      const fails = p.fails, factor = (set: number) => failChance(bits(set & team), fails, need, p.round)
      open.update(factor)
      if (mine !== open) mine.update(factor)
    }
  }
  for (const p of s.log) visit(p)
  // 正在表决的这支队伍：队长选了谁也是线索
  if (s.phase === 'vote') visit({ round: s.round, nth: s.rejects, leader: s.leader, team: s.team, votes: null, fails: null })
  return { open, mine, insight }
}
