/** 阿瓦隆的状态、夜晚视野和公开历史。纯函数，不引用界面。 */
import type { Seat } from '../core/types'
import type { Picks } from '../shared/simultaneous'
import { campOf, type Camp, type CastOptions, GOAL, needOf, type Role } from './data'

export interface AvalonOptions extends CastOptions {
  /** 组队限时（秒），0 为不限 */
  seconds: number
}
/** 一次组队提案。全部是公开信息，投票在表决翻开后才写进来 */
export interface Proposal {
  round: number
  /** 这一轮的第几次提案，从 0 数 */
  nth: number
  leader: Seat
  team: Seat[]
  votes: boolean[]
  passed: boolean
  /** 任务翻出几张失败；没出发或还没翻牌时为 null */
  fails: number | null
}
/** 我对某个人的了解：确定的坏人、梅林或莫甘娜、同伙 */
export type Mark = 'evil' | 'merlin' | 'ally'
export type Cause = 'quests' | 'rejects' | 'stab'
export interface AvalonState {
  options: AvalonOptions
  names: string[]
  /** 这份状态是谁的视角：座位号；-1 为观战；null 为完整状态（只有房主和全明牌复盘持有） */
  viewer: Seat | null
  phase: 'team' | 'vote' | 'quest' | 'stab' | 'over'
  /** 这一局有哪些身份，按固定顺序列出，不对应座位。公开 */
  cast: Role[]
  cut: Role[]
  /** 按座位的身份；不该知道的为 null */
  roles: Array<Role | null>
  /** 视角字段：我在夜晚看到的人。完整状态里全为 null */
  marks: Array<Mark | null>
  /** 第几轮任务，从 0 数 */
  round: number
  /** 这一轮已经连续否决几次 */
  rejects: number
  leader: Seat
  team: Seat[]
  /** 表决与任务牌都是同步暗选：谁选好了公开，选了什么要等全部选好 */
  votes: Picks<boolean>
  cards: Picks<boolean>
  log: Proposal[]
  /** 组队截止时间，不限时为 0 */
  endsAt: number
  stab: { seat: Seat; target: Seat; hit: boolean } | null
  winner: Camp | null
  cause: Cause | null
}
export type AvalonAction =
  | { type: 'team'; seats: Seat[] }
  | { type: 'vote'; ok: boolean }
  | { type: 'card'; ok: boolean }
  | { type: 'stab'; seat: Seat }
  | { type: 'time' }

export const playersOf = (s: AvalonState) => s.roles.length
export const isEvil = (role: Role | null | undefined) => !!role && campOf(role) === 'evil'

/**
 * 夜晚视野：seat 能看到谁。进入刺杀也不变，奥伯伦和其他坏人始终互不认识；open 为真表示终局身份已经公开。
 * 返回值按座位排列，派西维尔看到的两个人标记完全一样，座位顺序本身是随机发的，不透露谁是梅林。
 */
export function sightOf(roles: Array<Role | null>, seat: Seat, open = false): Array<Mark | null> {
  const mine = roles[seat]
  return roles.map((role, i) => {
    if (!mine || !role || i === seat) return null
    if (mine === 'merlin') return isEvil(role) && role !== 'mordred' ? 'evil' : null
    if (mine === 'percival') return role === 'merlin' || role === 'morgana' ? 'merlin' : null
    if (!isEvil(mine) || !isEvil(role)) return null
    return open || (mine !== 'oberon' && role !== 'oberon') ? 'ally' : null
  })
}

export interface Quest { round: number; team: Seat[]; fails: number; need: number; ok: boolean }
/** 已经完成的任务 */
export const questsOf = (s: AvalonState): Quest[] => s.log.flatMap((p) => {
  if (p.fails === null) return []
  const need = needOf(playersOf(s), p.round)
  return [{ round: p.round, team: p.team, fails: p.fails, need, ok: p.fails < need }]
})
/** 好人成功几次、坏人让几次失败 */
export function tallyOf(s: AvalonState) {
  const quests = questsOf(s), good = quests.filter((q) => q.ok).length
  return { good, evil: quests.length - good }
}
export const decided = (s: AvalonState) => { const t = tallyOf(s); return t.good >= GOAL ? 'good' : t.evil >= GOAL ? 'evil' : null }
export const assassinOf = (s: AvalonState): Seat => s.roles.indexOf('assassin')
