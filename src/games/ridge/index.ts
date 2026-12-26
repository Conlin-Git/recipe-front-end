import type { GameModule } from '../core/registry'
import type { Move } from '../shared/round'
import { engine, type State } from './engine'

const goal = '比对手先爬到 42 米，在风暴到来前扎营保住进度。'
const play =
  '掷风骰，小于等于风险就滑回营地。安全时二选一，前进等于点数的米数，与本次临时高度同奇偶再加 2 米（首步除外）。5、6 点风险加 2，其他加 1。'
const scoring = '扎营或滑落后换人并清空风险。扎营跨过任一 12 米刻度加 2 米。到顶立即赢，12 轮还没有人登顶就比较营地高度。'
const tip = '风险达到 6 必定滑落，记得及时扎营。'
const flow = [
  { title: '看桌面', text: goal },
  { title: '轮到你', text: play },
  { title: '结算', text: scoring },
]

export default {
  engine,
  view: () => import('./View.vue'),
  landscape: true,
  hint: true,
  undo: true,
  hotseat: true,
  secrets: false,
  rules: [...flow.map(({ title, text }) => ({ title, items: [text] })), { title: '小窍门', items: [tip] }],
  guide: { goal, flow, tour: [flow[0]!, flow[1]!] },
  explain: (_s: State, seat: number, a: Move, _viewer?: number) => ({
    text:
      '@' + seat + ' ' + (a.type === 'climb' ? '选择路线 ' + (a.at + 1) : a.type === 'camp' ? '扎营保存高度' : '掷骰探路'),
    why: tip,
  }),
  summarize: (s: State) => ({ breakdown: [{ label: '本局得分', values: s.scores.slice() }] }),
} satisfies GameModule
