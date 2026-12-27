import type { GameModule } from '../core/registry'
import type { Move } from '../shared/round'
import { engine, type State } from './engine'
import { name } from './engine'
const goal = 'Flip 7 · 先达到 200 分触发最后一次结算。要牌多拿分，或停牌锁定本轮得分。'
const flow = [
  { title: '目标', text: goal },
  {
    title: '你的行动',
    text: '每轮先轮流发一张。重复数字会爆牌，第二次机会可抵消一次重复，多出的护身牌要转送。冻结让指定玩家立刻停牌，连翻三张会强制翻牌，翻完再处理指向牌。',
  },
  {
    title: '结算',
    text: '所有人退出或有人集齐七种数字时结算。数字先翻倍，再加修饰牌和七张奖励 15 分，爆牌得零。整轮结束后总分最高获胜。',
  },
]
const tip = '94 张牌里有一张 0，1 至 12 各有与点数相同的张数。修饰牌、行动牌不算数字，只有牌堆用尽才洗回弃牌。'
export default {
  engine,
  view: () => import('./View.vue'),
  landscape: true,
  hint: true,
  undo: false,
  hotseat: true,
  secrets: false,
  rules: [...flow.map(({ title, text }) => ({ title, items: [text] })), { title: '补充说明', items: [tip] }],
  guide: { goal, flow, tour: flow.slice(0, 2) },
  explain: (_s: State, seat: number, a: Move, _viewer?: number) => ({
    text:
      '@' +
      seat +
      ' ' +
      (a.type === 'target'
        ? (_s.effects[0] ? name(_s.effects[0].card) : '指定目标') + ' → ' + (a.at + 1) + ' 号'
        : a.type === 'stay'
          ? '停牌'
          : '要牌'),
    why: tip,
  }),
  summarize: (s: State) => ({ breakdown: [{ label: '本局得分', values: s.scores.slice() }] }),
} satisfies GameModule
