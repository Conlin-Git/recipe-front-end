import type { GameModule } from '../core/registry'
import type { Move } from '../shared/round'
import { engine, type State } from './engine'

const goal = '把十六块土地变成一片溪谷。栖息条件越合适，动物得分越高。'
const play =
  '从四块中挑一块放在空地。溪流 1 分，和每格相邻溪流互加 1 分。松林与草地各 1 分，临水再加 2 分。每轮结束随机刷新一个备选。'
const scoring =
  '仅算上下左右。水鹿要溪流与草地，山雀要溪流与松林，白兔要松林与草地。满足一种得 2 分，两种得 7 分。铺满比总分，单人挑战 48 分。'
const tip = '水边留出空地，后面放的动物也能得到加分。'
const flow = [
  { title: '看桌面', text: goal },
  { title: '轮到你', text: play },
  { title: '结算', text: scoring },
]

export default {
  engine,
  view: () => import('./View.vue'),
  soloSeats: [1, 2, 3, 4],
  landscape: true,
  hint: true,
  undo: true,
  hotseat: true,
  secrets: false,
  rules: [...flow.map(({ title, text }) => ({ title, items: [text] })), { title: '小窍门', items: [tip] }],
  guide: { goal, flow, tour: [flow[0]!, flow[1]!] },
  explain: (_s: State, seat: number, a: Move, _viewer?: number) => ({
    text: '@' + seat + ' ' + ('将第 ' + (Math.floor(a.at / 16) + 1) + ' 张放入第 ' + ((a.at % 16) + 1) + ' 格'),
    why: tip,
  }),
  summarize: (s: State) => ({ breakdown: [{ label: '本局得分', values: s.scores.slice() }] }),
} satisfies GameModule
