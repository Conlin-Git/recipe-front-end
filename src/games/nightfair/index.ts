import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import type { Move } from '../shared/round'
import { engine, type State } from './engine'

const goal = '填满夜市九个摊位，横向比品种，纵向比专长。'
const play =
  '从三个摊位中挑一个安放。每摊 1 分。横排三种不同加 5 分，竖列三种相同加 9 分，只有两种加 4 分。换轮时还会刷新一个摊位。'
const scoring = '每座灯铺的上下左右，每个非灯铺摊位额外得 1 分。九轮后比较总分。'
const tip = '把灯铺安排在中央，可以照亮四个摊位。'
const flow = [
  { title: '看桌面', text: goal },
  { title: '轮到你', text: play },
  { title: '结算', text: scoring },
]

export default {
  engine,
  options: extensionFields('nightfair'),
  view: () => import('./View.vue'),
  landscape: true,
  hint: true,
  undo: true,
  hotseat: true,
  secrets: false,
  rules: [...flow.map(({ title, text }) => ({ title, items: [text] })), { title: '小窍门', items: [tip] }, { title: '扩展房规', items: ['每条对角线若两端同类、中央异类且无灯可获对街奖。每三轮按上中下排巡场，当前排新灯已有两家非灯邻铺加 2 分，每期一次。'] }],
  guide: { goal, flow, tour: [flow[0]!, flow[1]!] },
  explain: (_s: State, seat: number, a: Move, _viewer?: number) => ({
    text: '@' + seat + ' ' + ('将第 ' + (Math.floor(a.at / 9) + 1) + ' 张放入第 ' + ((a.at % 9) + 1) + ' 格'),
    why: tip,
  }),
  summarize: (s: State) => ({ breakdown: [{ label: '本局得分', values: s.scores.slice() }] }),
} satisfies GameModule
