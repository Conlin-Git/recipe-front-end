import type { GameModule } from '../core/registry'
import type { Move } from '../shared/round'
import { engine, type State } from './engine'

const goal = '共同排除危险电路。A 到 D 各有一条安全线，号码 1 至 4 各用一次。'
const play = '每步可公开一条自己的排除情报，或选择格子确认切断。切对后，同号线在别排都被排除。情报只能用桌面按钮传达。'
const scoring = '在倒数用完前切对四排就集体获胜。切错两次则全队失败。'
const tip = '如果某个号码只剩一排可以放，优先切断那一格。'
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
  undo: false,
  hotseat: false,
  secrets: true,
  rules: [...flow.map(({ title, text }) => ({ title, items: [text] })), { title: '小窍门', items: [tip] }],
  guide: { goal, flow, tour: [flow[0]!, flow[1]!] },
  explain: (_s: State, seat: number, a: Move, viewer?: number) => ({
    text:
      viewer != null && viewer !== seat
        ? '@' + seat + ' 完成了行动'
        : '@' + seat + ' ' + ((a.type === 'report' ? '公布排除情报 ' : '尝试切断 ') + 'ABCD'[a.at >> 2] + ((a.at % 4) + 1)),
    why: tip,
  }),
  summarize: (s: State) => ({ breakdown: [{ label: '本局得分', values: s.scores.slice() }] }),
  options: [{ key: 'tight', label: '紧急抢修', type: 'switch', hint: '仅有 8 步，默认 11 步' }],
} satisfies GameModule
