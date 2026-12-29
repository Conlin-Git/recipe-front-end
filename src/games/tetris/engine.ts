/**
 * 房间级裁定：谁先顶死、谁掉线、谁离开。
 * 双方各自在本机推进（sim.ts），过程走临时消息。权威双人局收场时重放输入并核对攻击批次。
 * 单机冲榜不结束这个状态：一局接一局都在界面里完成，成绩直接提交排行榜。
 */
import type { GameEngine, Seat } from '../core/types'
import { decodeBoard } from './board'
import { crossCheck, replayDuel, type Audit } from './duelProof'
import type { Parts, Tetris } from './sim'

export interface Report { ms: number; board: string; parts: Parts; lines: number; sent: number; combo: number; quads: number; spins: number; pieces: number }
export type Fate = 'play' | 'dead' | 'alive' | 'gone' | 'quit'
export interface State {
  seed: number; startAt: number
  preview?: number; holdWait?: number
  verified?: boolean; audit?: Array<Audit | null>
  fate: Fate[]; reports: Array<Report | null>
  /** 有人顶死后，最迟到这时出结果 */
  settleAt: number | null
  over: { winners: Seat[]; reason: string; unranked?: boolean } | null
}
export type Action =
  /** 我顶到顶了。foe 仅供旧局兼容，权威双人局不会采纳对手代报成绩。 */
  | { type: 'dead'; me: Report; foe: Report | null; trace?: string | null }
  /** 对手顶死或离开的那一刻我还活着 */
  | { type: 'alive'; me: Report; foe: Report | null; trace?: string | null }
  /** 对手失联太久，请求判定 */
  | { type: 'claim'; me: Report; foe: Report | null; trace?: string | null }
  | { type: 'settle' }
  /** ousted：被房主或管理员请出房间，由裁判替他交，玩家自己不能带 */
  | { type: 'quit'; ousted?: true }

export const COUNTDOWN = 4_000
/** 失联多久判负 */
export const OFFLINE_LIMIT = 20_000
/** 双方顶死相差不超过这么多毫秒（含最后一步）按同时顶死比较。 */
export const TIE_MS = 100
/** 该步已执行完且依旧存活，最早也只能在下一步顶死，已经超出同时顶死的窗口。 */
export const survived = (ms: number, other: number) => ms >= other + TIE_MS
/** 顶死后最多等对手多久。对手在线时一眨眼就有回音，这段时间留给正好断线、切后台的人回来 */
export const SETTLE = 10_000

const VOID = { winners: [] as Seat[], unranked: true, reason: '对战记录缺失或不一致，待复核，本局不计胜负' }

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
    // 联机回放沿用开局时写入的裁判版本。历史录像没有这一字段，仍按旧规则读取。
    ...(players.length === 2 && options.duelProofVersion === 1 ? { verified: true } : {}),
    ...(options.extVersion === 1 && (options.xPreview === 1 || options.xPreview === 2) ? { preview: options.xPreview } : {}),
    ...(options.extVersion === 1 && (options.xHoldWait === 1 || options.xHoldWait === 2) ? { holdWait: options.xHoldWait } : {}),
    seed, startAt: now + COUNTDOWN, fate: players.map(() => 'play' as const), reports: players.map(() => null), settleAt: null, over: null }),
  active: (s) => (s.over ? [] : s.fate.flatMap((f, seat) => (f === 'play' ? [seat] : []))),
  validate(s, seat, a, ctx) {
    if (s.over) return '这一局已经结束了'
    if (s.fate[seat] !== 'play') return '你的成绩已经交过了'
    const foe = s.fate.length === 2 ? 1 - seat : null
    if (s.verified && (a?.type === 'dead' || a?.type === 'alive' || a?.type === 'claim') &&
      validReport(a.me) && a.me.ms > Math.max(0, ctx.now - s.startAt)) return '等待裁判时钟追上'
    switch (a?.type) {
      case 'quit': return null
      case 'dead':
        if (!validReport(a.me) || (a.foe !== null && !validReport(a.foe))) return '成绩格式不正确'
        return ctx.now < s.startAt ? '还没有开始' : null
      case 'alive':
        if (!validReport(a.me) || (a.foe !== null && !validReport(a.foe))) return '成绩格式不正确'
        if (foe === null || s.fate[foe] === 'play') return '对手还在继续'
        return s.fate[foe] === 'dead' && !survived(a.me.ms, s.reports[foe]!.ms) ? '还没有撑到对手顶死的时刻' : null
      case 'claim':
        if (!validReport(a.me) || (a.foe !== null && !validReport(a.foe))) return '成绩格式不正确'
        if (foe === null || s.fate[foe] !== 'play') return '没有失联的对手'
        return ctx.now < s.startAt + OFFLINE_LIMIT / 2 ? '再等等对手' : null
      case 'settle': return s.settleAt !== null && ctx.now >= s.settleAt ? null : '还没到结算的时候'
      default: return '动作格式不正确'
    }
  },
  reduce(s, seat, a, ctx) {
    const fate = [...s.fate], reports = [...s.reports]
    const foe = fate.length === 2 ? 1 - seat : null, other = foe === null ? null : fate[foe]!
    let { over, settleAt } = s
    const audit = s.audit?.slice() ?? [null, null]
    let conflict = false
    const missed: Seat[] = []
    // 离开和到点结算不带成绩：别人夹带进来的没有查过，不能收
    if (a.type === 'dead' || a.type === 'alive' || a.type === 'claim') {
      if (s.verified) {
        const verified = replayDuel(s, seat, a.me.ms, a.trace)
        const report = verified && reportOf(verified.game)
        conflict = !verified || !report || verified.game.dead !== (a.type === 'dead') ||
          report.board !== a.me.board || report.parts.some((p, i) => p !== a.me.parts[i]) ||
          (['lines', 'sent', 'combo', 'quads', 'spins', 'pieces'] as const).some(k => report[k] !== a.me[k])
        if (!conflict && verified) {
          reports[seat] = report
          audit[seat] = verified.audit
          const rival = audit[1 - seat]
          if (rival) for (const [who, check] of [[seat, crossCheck(verified.audit, rival)], [1 - seat, crossCheck(rival, verified.audit)]] as const) {
            if (check === 'bad') conflict = true
            else if (check === 'missed') missed.push(who)
          }
        }
      } else {
        reports[seat] = a.me
        if (foe !== null && other !== 'dead') reports[foe] = a.foe ?? reports[foe]!
      }
    }
    fate[seat] = a.type === 'dead' || a.type === 'quit' ? a.type : 'alive'
    const win = (reason: string) => { over = { winners: [seat], reason } }
    const ended = other === 'quit' ? '有一方离开了对局' : `顶到顶分出胜负${foe !== null && reports[foe] ? `，用时 ${clock(reports[foe]!.ms)}` : ''}`
    // 被请出去的不是认输：快输的房主不能靠踢人赢
    if (a.type === 'quit' && a.ousted) over = { winners: [], unranked: true, reason: '有一方被请出房间，本局不计胜负' }
    // 对手顶死后，要交上记录才算赢。到点没交、直接离开，都没法核对是不是早就顶死了
    else if (conflict || (s.verified && other === 'dead' && (a.type === 'settle' || a.type === 'quit'))) {
      over = VOID
    } else if (a.type === 'claim') { fate[foe!] = 'gone'; win(`有一方掉线超过 ${OFFLINE_LIMIT / 1000} 秒`) }
    else if (a.type === 'alive' || a.type === 'settle') win(ended)
    else if (foe === null) over = { winners: [], reason: a.type === 'dead' ? `得分 ${totalOf(a.me)}，消了 ${a.me.lines} 行，坚持 ${clock(a.me.ms)}` : '提前结束了练习' }
    // 对手还在打：留一小段时间让他报上成绩，同时确认他确实撑得更久
    else if (other === 'play') settleAt = ctx.now + SETTLE
    else if (a.type === 'dead' && other === 'dead') over = compare(reports[0]!, reports[1]!)
    else if (a.type === 'quit' && other === 'quit') over = { winners: [], reason: '双方都离开了对局' }
    else win(ended)
    // 没收到的攻击只会帮漏收的人撑得更久：他照样输了就算数，靠这个赢或打平才不认
    if (over && missed.some((who) => over!.winners.includes(who))) over = VOID
    return { state: { ...s, ...(s.verified ? { audit: over ? [] : audit } : {}), fate, reports, settleAt: over ? null : settleAt, over }, events: [{ type: a.type, seat }] }
  },
  result: (s) => (s.over ? { ...s.over, ...(s.over.unranked ? {} : { scores: s.reports.map(totalOf) }) } : null),
  // 一方出局后不能无限等待。权威局顶死后等不到对方报告时本局不计胜负。
  deadline: (s) => { const left = s.fate.indexOf('play'); return s.over || s.settleAt === null || left < 0 ? null : { at: s.settleAt, seat: left, action: { type: 'settle' } } },
  // 只在有人离开、被请出或长时间掉线后才会轮到「托管」：没有代打，直接算退出
  ai: () => ({ type: 'quit' }),
}
