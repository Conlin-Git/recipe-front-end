/**
 * 游戏引擎契约。所有游戏实现同一接口，本地单机、同屏、联机、AI、复盘共用同一份规则代码。
 *
 * 硬性约定：
 * 1. 纯函数：init / reduce 不修改入参、不读时间、不用 Math.random。随机只能来自 ctx.rand（用 rngFrom 展开），时间只能来自 ctx.now。
 * 2. 状态必须可 JSON 序列化（不含 undefined、Map、Set、类实例），体积尽量 < 30KB。
 * 3. validate 返回给玩家看的中文原因，合法返回 null。reduce 只会收到通过 validate 的动作。
 * 4. 有隐藏信息的游戏必须实现 view，并保证返回值里没有别人的秘密；events 里若带秘密，用 viewEvents 处理。
 * 5. ai 收到的是该座位的 view，不能作弊；必须返回合法动作。
 */
import type { AwayMark } from './away'

export type Seat = number
export type Difficulty = 'easy' | 'normal' | 'hard'

export interface PlayerInfo {
  seat: Seat
  id: string
  name: string
  avatar: string | null
  kind: 'human' | 'ai' | 'empty'
  difficulty: Difficulty
  connected: boolean
  autopilot: boolean
  /** 联机时他暂时离开了，或者切到了后台；在桌上是 null，旧后端不给 */
  away?: AwayMark | null
}

export interface ActionContext {
  /** 只由本机会话在校验时设置，不通过动作消息传递 */
  local?: boolean
  /** 服务端（或本机 crypto）给出的 32 位随机数，每个动作各不相同 */
  rand: number
  /** 毫秒时间戳，联机时为服务端时间 */
  now: number
}

// 事件只用于触发动效与音效，丢了也不影响状态正确性
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface GameEvent { type: string; [key: string]: any }

export interface GameResult {
  /** 证据不完整的对局只显示结果说明，不写战绩，也不展示胜负。 */
  unranked?: boolean
  /** 全员获胜时，区分共同通关与并列平局 */
  cooperative?: boolean
  /** 获胜座位，平局可为多个。共同获胜包含全员，无胜者为空数组。 */
  winners: Seat[]
  /** 按座位顺序的最终得分 */
  scores?: number[]
  /** 一句话说明怎么赢的 */
  reason?: string
}

export interface SeatInfo { seat: Seat; name: string; kind: 'human' | 'ai' }

export interface GameEngine<S, A, O extends object = Record<string, unknown>> {
  defaultOptions: O
  init(players: SeatInfo[], seed: number, options: O, now: number): S
  /** 当前需要行动的座位；同时行动的游戏返回多个，结束返回空数组 */
  active(state: S): Seat[]
  validate(state: S, seat: Seat, action: A, ctx: ActionContext): string | null
  reduce(state: S, seat: Seat, action: A, ctx: ActionContext): { state: S; events: GameEvent[] }
  result(state: S): GameResult | null
  ai(view: S, seat: Seat, difficulty: Difficulty, rng: () => number): A
  /** 座位视角的脱敏状态；seat 为 null 表示观战者 */
  view?(state: S, seat: Seat | null): S
  viewEvents?(events: GameEvent[], seat: Seat | null, state: S): GameEvent[]
  /** 玩家条上显示的分数 */
  score?(state: S, seat: Seat): number | string
  /** 限时环节：到点后由房主代为提交该动作 */
  deadline?(state: S): { at: number; seat: Seat; action: A } | null
}

export interface OptionField {
  key: string
  label: string
  hint?: string
  type: 'switch' | 'select'
  /** 联机由裁判按本地规则走，这一项用不上，等待室和开房都不列 */
  soloOnly?: boolean
  /** 仅在关联选项匹配时展示。隐藏时保留选择，切回来可继续调整。 */
  excludes?: string[]
  when?: Record<string, string | number | boolean | string[]>
  choices?: Array<{ value: string | number; label: string }>
}

export function visibleOptions(fields: OptionField[], settings: Record<string, unknown>) {
  return fields.filter(({ when, excludes }) => !excludes?.some(k => !!settings[k]) && (!when || Object.entries(when).every(([key, value]) =>
    Array.isArray(value) ? value.includes(String(settings[key])) : settings[key] === value)))
}

/** 传给游戏界面组件的统一会话对象，本地与联机实现相同。 */
export interface GameSession<S = unknown, A = unknown> {
  readonly mode: 'local' | 'online' | 'replay'
  /** 我的视角下的状态（已脱敏） */
  readonly state: S
  readonly players: PlayerInfo[]
  /** 我的座位；观战为 null。同屏多人时为当前行动的真人座位 */
  readonly mySeat: Seat | null
  readonly active: Seat[]
  readonly isMyTurn: boolean
  readonly result: GameResult | null
  /** 动作已发出、等待确认 */
  readonly busy: boolean
  /** 单机桌的钟比真实时间慢多少毫秒（暂时离开、悔棋）。界面不直接用，走 core/clock.ts 的 tableNow */
  readonly lag?: number
  /** 现在显示的是本机先走出来的一步，等确认后才算数；只有联机且模块声明了 foresee 才会出现 */
  readonly previewing?: boolean
  dispatch(action: A): void
  /** 订阅事件（动效、音效）。返回取消订阅函数，组件卸载时自动取消 */
  onEvents(listener: (events: GameEvent[], state: S, previous: S | null) => void): () => void
}
