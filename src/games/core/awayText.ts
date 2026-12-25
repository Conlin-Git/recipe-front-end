/** 暂时离开在同桌眼里怎么说。和 away.ts 分开放：这些只有进了对局才用得到，不进首屏。 */
import type { AwayMark } from './away'

const WHY: Record<AwayMark['why'], string> = { '': '暂时离开', water: '倒水去了', phone: '接电话去了', recipe: '看菜谱去了', soon: '马上回来', bg: '切出去了' }
export const awayText = (mark: AwayMark) => WHY[mark.why] ?? WHY['']
/** 切到后台先等几秒再说：回条消息就回来的，不用惊动同桌 */
export const awayShown = (mark: AwayMark | null | undefined, now: number) => !!mark && (mark.why !== 'bg' || now - mark.at > 5000)
