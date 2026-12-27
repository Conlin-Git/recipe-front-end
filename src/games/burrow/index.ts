import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import type { Move } from '../shared/round'
import { engine, type State } from './engine'

const goal = '跑过 40 步触发最后一轮结算，每只动物有自己的绝活。'
const play =
  '每轮共用 1 至 4 步基础速度。慢跑回 2 力，跟跑耗 1 力追上至多 4 步差距，冲刺耗 2 力多走 5 步。按钮已合计角色奖励。'
const scoring = '体力上限 5，跨过十步刻度可补 1 力。任何人冲线后跑完本轮，最远者赢。'
const tip = '跟跑适合落后时用。接近补给站，可以提前花掉体力。'
const flow = [
  { title: '看桌面', text: goal },
  { title: '轮到你', text: play },
  { title: '结算', text: scoring },
]

export default {
  engine,
  options: extensionFields('burrow'),
  view: () => import('./View.vue'),
  landscape: true,
  hint: true,
  undo: true,
  hotseat: true,
  secrets: false,
  rules: [...flow.map(({ title, text }) => ({ title, items: [text] })), { title: '小窍门', items: [tip] }, { title: '弯道补给与压线借风', items: ['跨 10、20、30 步时冲刺不停靠补给，40 步照常。每人整场一次，轮初落后至少 5 步可用借风跟跑，耗 1 力，再加设定步数。'] }],
  guide: { goal, flow, tour: [flow[0]!, flow[1]!] },
  explain: (_s: State, seat: number, a: Move, _viewer?: number) => ({
    text: '@' + seat + ' ' + (a.type === 'wind' ? '借风跟跑' : ['慢跑', '跟跑', '冲刺'][a.at]),
    why: tip,
  }),
  summarize: (s: State) => ({ breakdown: [{ label: '本局得分', values: s.scores.slice() }] }),
} satisfies GameModule
