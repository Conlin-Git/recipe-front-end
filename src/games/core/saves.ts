/**
 * 单机桌游的进度：走一步存一步，刷新、关掉再来都能接着打。
 *
 * 引擎是确定性的，存下种子和每一步就够了，恢复时从头重放一遍。规则改过、对不上的旧进度直接作废，不硬接。
 * 只留最近玩的三款，各留一局。
 */
import type { RoomKind } from '../catalog'
import { isRecord, readBox, writeBox } from '../../utils/localBox'
import type { GameModule } from './registry'
import { rebuild, type LocalSession, type ReplayData } from './session'
import type { Difficulty } from './types'

export interface SoloSetup { seats: number; difficulty: Difficulty; hotseat: boolean; options: object }
export interface Save { kind: RoomKind; who: string; at: number; setup: SoloSetup; replay: ReplayData; /** 悔棋后还没用掉的随机数 */ fate?: number[]; /** 存的时候桌上的钟慢多少毫秒 */ lag?: number; /** 存的那一刻局面的指纹 */ mark?: number }
const KEY = 'fz_solo', KEEP = 3
const valid = (v: unknown): v is Save => isRecord(v) && typeof v.kind === 'string' && typeof v.who === 'string' && typeof v.at === 'number' && isRecord(v.setup)
  && isRecord(v.replay) && Array.isArray(v.replay.log) && v.replay.log.length > 0 && Array.isArray(v.replay.players) && typeof v.replay.seed === 'number'
/** 局面的指纹。规则改过以后，旧进度的每一步可能都还合法，重放出来却已经是另一个局面 */
function markOf(state: unknown) { let h = 0x811c9dc5; for (const c of JSON.stringify(state)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0; return h }
const all = () => readBox(KEY, (v) => (Array.isArray(v) ? v.filter(valid) : []))

/** 自己动过手、还没打完的才值得存。方块这类实时的接不上，不存 */
export function saveSolo(kind: RoomKind, who: string, module: GameModule, setup: SoloSetup, session: LocalSession) {
  const { players, log } = session.replay
  if (session.result) return dropSolo(kind)
  if (module.realtime) return
  if (!log.some((step) => players[step.seat]?.kind === 'human')) return dropSolo(kind) // 一路悔棋悔回了开局
  const list = [{ kind, who, at: Date.now(), setup, replay: session.replay, fate: session.unspent, lag: session.lag, mark: markOf(session.board) } satisfies Save, ...all().filter((s) => s.kind !== kind)].slice(0, KEEP)
  // 空间不够就只留眼前这一局
  if (!writeBox(KEY, list)) writeBox(KEY, list.slice(0, 1))
}
export function dropSolo(kind: RoomKind) {
  const left = all().filter((s) => s.kind !== kind)
  if (left.length) writeBox(KEY, left); else try { localStorage.removeItem(KEY) } catch { /* 读写不了，本来也没存下 */ }
}
export const findSolo = (kind: RoomKind, who: string) => all().find((s) => s.kind === kind && s.who === who) ?? null
export const latestSolo = (who: string) => all().find((s) => s.who === who) ?? null

/** 重放出每一步的局面；对不上返回 null */
export function replaySolo(module: GameModule, save: Save): { replay: ReplayData; states: unknown[]; at: number; fate: number[]; lag: number } | null {
  try {
    const states = rebuild(module, save.replay)
    if (states.length !== save.replay.log.length + 1 || module.engine.result(states.at(-1))) return null
    // 没有指纹的是更新前存的：那时疯狂骆驼的灰骰子走法不一样，重放出来的骆驼位置会变，不接
    const last = states.at(-1)
    if (save.mark === undefined) {
      if (save.kind === 'camelup' && (save.replay.options as { crazy?: boolean }).crazy) return null
    } else if (save.mark !== markOf(last)) {
      // 旧海龟汤只保留最近 200 条。仍要逐项校验旧局面，新增的累计条数由完整日志重建。
      if (save.kind !== 'soup' || !Array.isArray(last?.dropped)) return null
      const { dropped: _dropped, ...legacy } = last
      if (save.mark !== markOf(legacy)) return null
    }
    return { replay: save.replay, states, at: save.at, fate: Array.isArray(save.fate) ? save.fate.filter(Number.isFinite) : [], lag: Number.isFinite(save.lag) ? save.lag! : 0 }
  } catch { return null }
}
