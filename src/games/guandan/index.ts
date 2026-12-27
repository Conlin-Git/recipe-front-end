import type { GameModule } from '../core/registry'
import { extensionFields } from '../core/extensions'
import type { Move } from '../shared/round'
import { engine, RELAY, type State } from './engine'

const goal = '四人两副牌，隔座是队友。先走完的一方赢，队友第二、三、四名分别升 3、2、1 级。'
const play =
  '单张、对子、三张、三带二、五张顺子、三连对、两连三张。同型比点数，大小王高于级牌。顺子中级牌还原本点，A 可作首尾。红心级牌能配普通牌，单出算本级。'
const scoring = '炸弹压普通牌，按张数再比点数，同花顺介于五炸和六炸之间，四王最大。全过后由领出者接着出，已出完则队友接风。'
const tip =
  '升级赛从 2 起，进贡自动交最大非配牌，收到贡牌后还一张不超过 10 的非级牌，无则还最小。双下双贡，两张大王抗贡。打 A 时头游且队友不垫底即过关。'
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
  rules: [...flow.map(({ title, text }) => ({ title, items: [text] })), { title: '小窍门', items: [tip] },
    { title: '扩展房规', items: ['让先每队每副限一次，选牌后声明。拿下这墩且两人均有余牌才转交给队友。被压或出完接风不扣次数。', '低还贡把升级赛的 10 点上限改为 8 或 9，仍须避开级牌，无合适的就还最小牌。'] }],
  guide: { goal, flow, tour: [flow[0]!, flow[1]!] },
  explain: (_s: State, seat: number, a: Move, viewer?: number) => ({
    text:
      a.type === 'play' && a.at === RELAY ? '@' + seat + ' 出牌并声明让先' : viewer != null && viewer !== seat
        ? '@' + seat + ' 完成了行动'
        : '@' +
          seat +
          ' ' +
          (a.type === 'pass' ? '过牌' : a.type === 'return' ? '还贡' : '打出 ' + a.cards!.length + ' 张牌'),
    why: tip,
  }),
  summarize: (s: State) => ({ breakdown: [{ label: '本局得分', values: s.scores.slice() }] }),
  options: [
    { key: 'match', type: 'switch', label: '升级赛', hint: '从 2 打到 A，含进贡和还贡，关闭只打一局' },
    {
      key: 'level',
      type: 'select',
      label: '单局级牌',
      choices: ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'].map((label, value) => ({ value, label })),
    },
    ...extensionFields('guandan'),
  ],
} satisfies GameModule
