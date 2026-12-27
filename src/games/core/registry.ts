/** 游戏模块注册表：规则、界面、说明全部按需加载，进入某款游戏前不下载它的代码。 */
import type { Component } from 'vue'
import type { RoomKind } from '../catalog'
import type { GameEngine, OptionField, Seat } from './types'

/** 首玩引导的一步：高亮带 data-tour="step-N" 的元素，N 从 1 开始 */
export interface TourStep { title: string; text: string }
/** 规则弹窗顶部的图文速览 */
export interface GameGuide {
  /** 一句话胜利目标 */
  goal: string
  /** 一个回合的三步 */
  flow: Array<{ title: string; text: string }>
  /** 图例与速查：色块、造价等 */
  legend?: { title: string; items: Array<{ color?: string; label: string; text?: string; chips?: Array<{ color: string; text: string }> }> }
  tour: TourStep[]
}
/** 高亮位置：选择器，或某个元素里的一块（按宽高比例，给整张 SVG 棋盘用） */
export type HintTarget = string | { in: string; x: number; y: number; w: number; h: number }
/** 对一个动作的中文说明。文案里的 @n 由外壳换成座位 n 的名字 */
export interface Explained { text: string; why?: string; targets?: HintTarget[] }
/** 终局得分构成：每行一个得分项，按座位给值。plain 的行只作参考，不标最高 */
export interface Summary { breakdown?: Array<{ label: string; values: number[]; plain?: boolean }> }

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface GameModule {
  engine: GameEngine<any, any, any>
  view: () => Promise<{ default: Component }>
  options?: OptionField[]
  /** 规则说明，支持简单段落与列表 */
  rules: Array<{ title: string; items: string[] }>
  /** 需要大模型的 AI（行动代号队长等）；失败时回退到 engine.ai */
  remoteAi?: (view: any, seat: Seat) => Promise<any>
  /** 这一局要不要用 remoteAi，由房规决定；不写就总是先试 */
  remoteOn?: (view: any) => boolean
  /** AI 出手前等多少毫秒，默认 650。全员同时暗选的环节给短一点，免得一桌 AI 排队思考；state 是完整局面 */
  aiDelay?: (state: any) => number
  /**
   * 联机时哪些动作可以不等确认、先在本机走给自己看。只能放结果不靠随机数的动作，而且引擎不能有隐藏信息（没有 view）。
   * 声明了它，不合法的动作也会当场提示，不用等一个来回。
   */
  foresee?: (action: any) => boolean
  /** 开局前补充选项，例如向服务端要题目 */
  prepare?: (options: any, context: { room: string | null }) => Promise<any>
  /** 可选本地人数（单机时显示人数选择） */
  soloSeats?: number[]
  /** 正忙着、不该催的人，和他在做什么：你画我猜的画手一直算在行动，但他不是在想 */
  busy?: (state: any) => Record<Seat, string>
  /** 支持同一台设备轮流操作 */
  hotseat?: boolean
  /** 微信端允许在对局内切换横竖屏 */
  landscape?: boolean
  /** 终局演出需要的毫秒数，之后才弹出结算（默认 900） */
  outro?: number
  guide?: GameGuide
  /**
   * 解说一个动作：复盘逐步解说与「提示一步」共用。state 是动作发生前的局面。
   * viewer 只在复盘选了某人的视角、而且这一步是别人走的时候才有：state 已经按他的视角脱敏，动作还是原样，
   * 里面他当时看不到的（留了哪张、押了谁、暗选了什么）不能说出来，换成不带名字的说法。
   */
  explain?: (state: any, seat: Seat, action: any, viewer?: Seat) => Explained
  /** 单机时提供「提示一步」，需要有本地 AI 和 explain */
  hint?: boolean
  /** 单机与同屏时提供「悔棋」 */
  undo?: boolean
  /** 复盘时可以切换「全明牌 / 某位玩家的视角」 */
  secrets?: boolean
  summarize?: (state: any) => Summary
  /** 各自实时进行的对战，没有 AI 代打：联机至少两人才能开始、不自动弹新手引导，离开时用这里的提示 */
  realtime?: { leave: string; leaveSolo: string }
  /** 靠手速、打到一半的东西在界面里：人一走就接不上了，不给「暂时离开」，切到后台也不请 AI 代打 */
  attended?: boolean
}

/** 不走回合制引擎的房间（小霸王、放映室）：界面直接使用房间连接收发消息，单机时 conn 为 null。 */
export interface CustomModule {
  custom: true
  options?: OptionField[]
  view: () => Promise<{ default: Component }>
  rules: GameModule['rules']
  guide?: GameGuide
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
