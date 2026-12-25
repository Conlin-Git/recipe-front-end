/** 暂时离开的牌桌：外壳、首页和小牌共用的开关。这一份进首屏，只放非要不可的；其余的在 comeback.ts、awayText.ts、micLoan.ts。 */
import { shallowRef } from 'vue'
import type { RoomKind } from '../catalog'

/** 离开时跟同桌说的理由；空着就是没说 */
export type AwayWhy = '' | 'water' | 'phone' | 'recipe' | 'soon'
/** 同桌看到的：多一种「切出去了」，是页面切到后台，不是自己点的 */
export interface AwayMark { why: AwayWhy | 'bg'; at: number }

export interface AwayTable { path: string; kind: RoomKind; name: string; online: boolean; /** 从什么时候起不在桌上 */ at: number }
/** 正留着的那一桌：座位、连接、语音都还在。同一时间只留一桌 */
export const awayTable = shallowRef<AwayTable | null>(null)

/** 有一桌还留着时，由小牌挂上：网站更新了、非刷新不可的时候先问一句 */
export const askReload = shallowRef<((reload: () => void) => void) | null>(null)
