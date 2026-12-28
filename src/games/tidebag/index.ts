import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import type { Move } from '../shared/round'
import { engine, type State } from './engine'
import { justSettled, name, stopScore } from './engine'
const goal = 'Flip 7 · 轮末最高分达到 200 分即胜，最高分并列则全员加赛。要牌多拿分，或停牌锁定本轮得分。'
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
  options: extensionFields('tidebag'),
  view: () => import('./View.vue'),
  // 上一轮的结算只写到有人动手为止，牌友等一等，看得完
  aiDelay: (s: State) => (justSettled(s) ? 2200 : 650),
  landscape: true,
  hint: true,
  undo: false,
  hotseat: true,
  secrets: false,
  rules: [...flow.map(({ title, text }) => ({ title, items: [text] })), { title: '补充说明', items: [tip] },
    { title: '四张小满与舍盾加码', items: ['主动停牌时恰有四张数字，且含 0 至 4 任一张，另加指定分数。冻结不算主动停牌。', '每人每轮一次，主动要牌时可先弃掉第二次机会，若本次翻出新数字，另加 6 分。两项可叠加，不受翻倍影响，爆牌全部归零。'] },
  ],
  guide: { goal, flow, tour: flow.slice(0, 2) },
  explain: (_s: State, seat: number, a: Move, _viewer?: number) => ({
    text:
      '@' +
      seat +
      ' ' +
      (a.type === 'target'
        ? (_s.effects[0] ? name(_s.effects[0].card) : '指定目标') + ' → ' + (a.at + 1) + ' 号'
        : a.type === 'stay'
          ? (_s.fourStop || _s.risk ? '停牌收下 ' + stopScore(_s, seat) + ' 分' : '停牌')
          : a.type === 'risk' ? '弃第二次机会，要牌翻新数字另加 6 分' : '要牌'),
    why: tip,
  }),
  summarize: (s: State) => ({ breakdown: [{ label: '本局得分', values: s.scores.slice() }] }),
} satisfies GameModule
