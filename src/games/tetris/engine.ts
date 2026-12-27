/**
 * 房间级裁定：谁先顶死、谁掉线、谁离开。
 * 方块怎么落由双方各自在本机推进（sim.ts），过程走临时消息；这里只记开局时间、种子和每个人的收场成绩。
 * 单机冲榜不结束这个状态：一局接一局都在界面里完成，成绩直接提交排行榜。
 */
import type { GameEngine, Seat } from '../core/types'
import { decodeBoard } from './board'
import type { Parts, Tetris } from './sim'

export interface Report { ms: number; board: string; parts: Parts; lines: number; sent: number; combo: number; quads: number; spins: number; pieces: number }
export type Fate = 'play' | 'dead' | 'alive' | 'gone' | 'quit'
export interface State {
  seed: number; startAt: number
  preview?: number; holdWait?: number
  fate: Fate[]; reports: Array<Report | null>
  /** 有人顶死后，最迟到这时出结果 */
  settleAt: number | null
  over: { winners: Seat[]; reason: string } | null
}
export type Action =
  /** 我顶到顶了。foe 是我最后看到的对手成绩，对手来不及上报时用它 */
  | { type: 'dead'; me: Report; foe: Report | null }
  /** 对手顶死或离开的那一刻我还活着 */
  | { type: 'alive'; me: Report; foe: Report | null }
  /** 对手失联太久，请求判定 */
  | { type: 'claim'; me: Report; foe: Report | null }
  | { type: 'settle' }
  | { type: 'quit' }

export const COUNTDOWN = 4_000
/** 失联多久判负 */
export const OFFLINE_LIMIT = 20_000
/** 相差不到这么多毫秒算同时顶死 */
export const TIE_MS = 100
const SETTLE = 3_000

const int = (v: unknown, max = 1e9) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max
export function validReport(r: unknown): r is Report {
  const d = r as Report | null
  return !!d && typeof d === 'object' && int(d.ms) && decodeBoard(d.board) !== null && Array.isArray(d.parts) && d.parts.length === 4 && d.parts.every((n) => int(n))
    && [d.lines, d.sent, d.combo, d.quads, d.spins, d.pieces].every((n) => int(n, 1e7))
}
export const totalOf = (r: Report | null) => (r ? r.parts.reduce((a, b) => a + b, 0) : 0)
export const reportOf = (s: Tetris): Report => ({ ms: s.time, board: s.save().board, parts: [...s.parts], lines: s.lines, sent: s.sent, combo: Math.max(0, s.bestCombo), quads: s.quads, spins: s.spins, pieces: s.pieces })
export const clock = (ms: number) => { const n = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` }

/** 双方都顶死：撑得久的赢；几乎同时就比发送行数，再比得分，还一样算平局 */
function compare(a: Report, b: Report): { winners: Seat[]; reason: string } {
  const pick = (d: number): Seat[] => (d > 0 ? [0] : [1])
  if (Math.abs(a.ms - b.ms) > TIE_MS) return { winners: pick(a.ms - b.ms), reason: `先后顶到顶，只差 ${(Math.abs(a.ms - b.ms) / 1000).toFixed(1)} 秒` }
  if (a.sent !== b.sent) return { winners: pick(a.sent - b.sent), reason: '同时顶到顶，发送的垃圾行多的一方获胜' }
  const d = totalOf(a) - totalOf(b)
  return d ? { winners: pick(d), reason: '同时顶到顶，得分高的一方获胜' } : { winners: [0, 1], reason: '同时顶到顶，成绩也一样' }
}

export const engine: GameEngine<State, Action> = {
  defaultOptions: {},
  init: (players, seed, options, now) => ({
    ...(options.extVersion === 1 && (options.xPreview === 1 || options.xPreview === 2) ? { preview: options.xPreview } : {}),
    ...(options.extVersion === 1 && (options.xHoldWait === 1 || options.xHoldWait === 2) ? { holdWait: options.xHoldWait } : {}),
    seed, startAt: now + COUNTDOWN, fate: players.map(() => 'play' as const), reports: players.map(() => null), settleAt: null, over: null }),
  active: (s) => (s.over ? [] : s.fate.flatMap((f, seat) => (f === 'play' ? [seat] : []))),
  validate(s, seat, a, ctx) {
    if (s.over) return '这一局已经结束了'
    if (s.fate[seat] !== 'play') return '你的成绩已经交过了'
    const foe = s.fate.length === 2 ? 1 - seat : null
    switch (a?.type) {
      case 'quit': return null
      case 'dead':
        if (!validReport(a.me) || (a.foe !== null && !validReport(a.foe))) return '成绩格式不正确'
        return ctx.now < s.startAt ? '还没有开始' : null
      case 'alive':
        if (!validReport(a.me) || (a.foe !== null && !validReport(a.foe))) return '成绩格式不正确'
        if (foe === null || s.fate[foe] === 'play') return '对手还在继续'
        return s.fate[foe] === 'dead' && a.me.ms < s.reports[foe]!.ms ? '还没有撑到对手顶死的时刻' : null
      case 'claim':
        if (!validReport(a.me) || (a.foe !== null && !validReport(a.foe))) return '成绩格式不正确'
        if (foe === null || s.fate[foe] !== 'play') return '没有失联的对手'
        return ctx.now < s.startAt + OFFLINE_LIMIT / 2 ? '再等等对手' : null
      case 'settle': return s.settleAt !== null && ctx.now >= s.settleAt - 500 ? null : '还没到结算的时候'
      default: return '动作格式不正确'
    }
  },
  reduce(s, seat, a, ctx) {
    const fate = [...s.fate], reports = [...s.reports]
    const foe = fate.length === 2 ? 1 - seat : null, other = foe === null ? null : fate[foe]!
    let { over, settleAt } = s
    // 离开和到点结算不带成绩：别人夹带进来的没有查过，不能收
    if (a.type === 'dead' || a.type === 'alive' || a.type === 'claim') {
      reports[seat] = a.me
      // 顶死的人已经自己报过成绩，其余情况用我最后看到的
      if (foe !== null && other !== 'dead') reports[foe] = a.foe ?? reports[foe]!
    }
    fate[seat] = a.type === 'dead' || a.type === 'quit' ? a.type : 'alive'
    const win = (reason: string) => { over = { winners: [seat], reason } }
    const ended = other === 'quit' ? '有一方离开了对局' : `顶到顶分出胜负${foe !== null && reports[foe] ? `，用时 ${clock(reports[foe]!.ms)}` : ''}`
    if (a.type === 'claim') { fate[foe!] = 'gone'; win(`有一方掉线超过 ${OFFLINE_LIMIT / 1000} 秒`) }
    else if (a.type === 'alive' || a.type === 'settle') win(ended)
    else if (foe === null) over = { winners: [], reason: a.type === 'dead' ? `得分 ${totalOf(a.me)}，消了 ${a.me.lines} 行，坚持 ${clock(a.me.ms)}` : '提前结束了练习' }
    // 对手还在打：留一小段时间让他报上成绩，同时确认他确实撑得更久
    else if (other === 'play') settleAt = ctx.now + SETTLE
    else if (a.type === 'dead' && other === 'dead') over = compare(reports[0]!, reports[1]!)
    else if (a.type === 'quit' && other === 'quit') over = { winners: [], reason: '双方都离开了对局' }
    else win(ended)
    return { state: { ...s, fate, reports, settleAt: over ? null : settleAt, over }, events: [{ type: a.type, seat }] }
  },
  result: (s) => (s.over ? { winners: s.over.winners, scores: s.reports.map(totalOf), reason: s.over.reason } : null),
  // 一方已经出局，另一方迟迟没有回应（正好掉线）时按他还活着算，不会卡住
  deadline: (s) => { const left = s.fate.indexOf('play'); return s.over || s.settleAt === null || left < 0 ? null : { at: s.settleAt, seat: left, action: { type: 'settle' } } },
  // 只在有人离开、被请出或长时间掉线后才会轮到「托管」：没有代打，直接算退出
  ai: () => ({ type: 'quit' }),
}
