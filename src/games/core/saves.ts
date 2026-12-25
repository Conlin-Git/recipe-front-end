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
export interface Save { kind: RoomKind; who: string; at: number; setup: SoloSetup; replay: ReplayData; /** 悔棋后还没用掉的随机数 */ fate?: number[] }
const KEY = 'fz_solo', KEEP = 3
const valid = (v: unknown): v is Save => isRecord(v) && typeof v.kind === 'string' && typeof v.who === 'string' && typeof v.at === 'number' && isRecord(v.setup)
  && isRecord(v.replay) && Array.isArray(v.replay.log) && v.replay.log.length > 0 && Array.isArray(v.replay.players) && typeof v.replay.seed === 'number'
const all = () => readBox(KEY, (v) => (Array.isArray(v) ? v.filter(valid) : []))

/** 自己动过手、还没打完的才值得存。方块这类实时的接不上，不存 */
export function saveSolo(kind: RoomKind, who: string, module: GameModule, setup: SoloSetup, session: LocalSession) {
  const { players, log } = session.replay
  if (session.result) return dropSolo(kind)
  if (module.realtime) return
  if (!log.some((step) => players[step.seat]?.kind === 'human')) return dropSolo(kind) // 一路悔棋悔回了开局
  const list = [{ kind, who, at: Date.now(), setup, replay: session.replay, fate: session.unspent } satisfies Save, ...all().filter((s) => s.kind !== kind)].slice(0, KEEP)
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
export function replaySolo(module: GameModule, save: Save): { replay: ReplayData; states: unknown[]; at: number; fate: number[] } | null {
  try {
    const states = rebuild(module, save.replay)
    if (states.length !== save.replay.log.length + 1 || module.engine.result(states.at(-1))) return null
    return { replay: save.replay, states, at: save.at, fate: Array.isArray(save.fate) ? save.fate.filter(Number.isFinite) : [] }
  } catch { return null }
}
