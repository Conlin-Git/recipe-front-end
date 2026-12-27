import type { GameModule } from '../core/registry'
import { extensionFields } from '../core/extensions'
import type { Move } from '../shared/round'
import { engine, type State } from './engine'

const names: Record<string, string> = { march: '进驻', hit: '突袭', fire: '炮击', reinforce: '增援', build: '拆炮筑垒' }
const goal = '红蓝两军争夺四处据点。全歼敌军，或在 16 轮后占领更高价值的领地。'
const play = '选相邻空地进驻，或点己方格增援到最多三队。突袭相邻敌格削去一队，从两个方向夹击削两队。守军耗尽就占领。'
const scoring = '每军可远射两次，削去非相邻敌格一队，清空后不占领。每处据点值 3 分，普通格 1 分。'
const tip = '优先巩固据点，单兵据点很容易被对方远射清空。'
const flow = [
  { title: '看桌面', text: goal },
  { title: '轮到你', text: play },
  { title: '结算', text: scoring },
]

export default {
  engine,
  options: extensionFields('tinfort'),
  view: () => import('./View.vue'),
  landscape: true,
  hint: true,
  undo: true,
  hotseat: true,
  secrets: false,
  rules: [...flow.map(({ title, text }) => ({ title, items: [text] })), { title: '小窍门', items: [tip] },
    { title: '扩展房规', items: ['补给连线按正交相连的己方地块判断。从起始角连通的据点多得 1 或 2 分，断线即失效。', '拆炮筑垒每方一次。用一手和一枚炮弹把单队据点增援至三队。'] }],
  guide: { goal, flow, tour: [flow[0]!, flow[1]!] },
  explain: (_s: State, seat: number, a: Move, _viewer?: number) => ({
    text: '@' + seat + ' ' + (names[a.type] + '第 ' + (a.at + 1) + ' 格'),
    why: tip,
  }),
  summarize: (s: State) => ({ breakdown: [{ label: '本局得分', values: s.scores.slice() }] }),
} satisfies GameModule
