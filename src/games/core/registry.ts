/** 游戏模块注册表：规则、界面、说明全部按需加载，进入某款游戏前不下载它的代码。 */
import type { Component } from 'vue'
import type { RoomKind } from '../catalog'
import type { GameEngine, OptionField, Seat } from './types'

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface GameModule {
  engine: GameEngine<any, any, any>
  view: () => Promise<{ default: Component }>
  options?: OptionField[]
  /** 规则说明，支持简单段落与列表 */
  rules: Array<{ title: string; items: string[] }>
  /** 需要大模型的 AI（行动代号队长等）；失败时回退到 engine.ai */
  remoteAi?: (view: any, seat: Seat) => Promise<any>
  /** 开局前补充选项，例如向服务端要题目 */
  prepare?: (options: any, context: { room: string | null }) => Promise<any>
  /** 可选本地人数（单机时显示人数选择） */
  soloSeats?: number[]
  /** 支持同一台设备轮流操作 */
  hotseat?: boolean
  /** 终局演出需要的毫秒数，之后才弹出结算（默认 900） */
  outro?: number
}

/** 不走回合制引擎的房间（小霸王、放映室）：界面直接使用房间连接收发消息，单机时 conn 为 null。 */
export interface CustomModule {
  custom: true
  view: () => Promise<{ default: Component }>
  rules: GameModule['rules']
}
export type RoomModule = GameModule | CustomModule
export const isCustom = (m: RoomModule): m is CustomModule => 'custom' in m

type Loader = () => Promise<{ default: RoomModule }>
const modules = import.meta.glob<{ default: RoomModule }>('../*/index.ts') as Record<string, Loader>

export async function loadGame(kind: RoomKind): Promise<RoomModule> {
  const loader = modules[`../${kind}/index.ts`]
  if (!loader) throw new Error('这款游戏还没有准备好')
  return (await loader()).default
}
export const hasModule = (kind: string) => `../${kind}/index.ts` in modules

/** Worker 里只加载规则引擎，不拉取界面代码 */
const engines = import.meta.glob<{ engine: GameEngine<any, any, any> }>('../*/engine.ts')
export async function loadEngine(kind: string) {
  const loader = engines[`../${kind}/engine.ts`]
  if (!loader) throw new Error(`缺少引擎：${kind}`)
  return (await loader()).engine
}
