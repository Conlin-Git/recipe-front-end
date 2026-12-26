import type { GameModule } from '../core/registry'
import type { Move } from '../shared/round'
import { engine, type State } from './engine'

const goal = '四趟航程里把尽可能多的贝壳安全带回港口。'
const play =
  '浅滩得 2 分并补一枚浮标，深潜得贝号加 3 分。每次随机拾到 1 至 6 号贝，潮汐号另奖 4 分。重复时有浮标就消耗它，否则本趟归零。'
const scoring = '回港把船上的分数入账。六格装满自动回港并多得 8 分。每人四趟后比较总分。'
const tip = '浮标最多一枚，已经有浮标时可以放心深潜。'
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
    text: '@' + seat + ' ' + (a.type === 'dock' ? '回港结算' : a.type === 'dive' ? '潜入深海' : '在浅滩拾贝'),
    why: tip,
  }),
  summarize: (s: State) => ({ breakdown: [{ label: '本局得分', values: s.scores.slice() }] }),
} satisfies GameModule
