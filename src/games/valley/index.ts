import type { GameModule } from '../core/registry'
import { extensionFields } from '../core/extensions'
import type { Move } from '../shared/round'
import { engine, habitats, type State } from './engine'
import { landscape, names } from './land'
import { patterns, value } from './animals'
const goal = 'Harmonies · 拿取三枚地形，叠山种树、营造栖息地。每回合还可选一张动物卡，随时安置动物。'
const flow = [
  { title: '目标', text: goal },
  {
    title: '你的行动',
    text: '三个圆片可任意顺序放置。灰山最多三层，绿树可垫一至两层木，红屋可垫一层灰、红或木。动物落在图案首格，旋转后也能匹配，落户后不能再叠。',
  },
  {
    title: '结算',
    text: '树按高度得 1、3、7 分，有邻山的山同理。每片相连的两块以上田得 5 分。屋邻接三种颜色得 5 分。河流按最远两点的最短路计分，岛屿每片 5 分。余两格或补不满时打完本轮，平分比较动物数量。',
  },
]
const tip =
  '方桌使用自制的 32 张栖息地卡。△ 表示两邻格成三角，角表示相隔一格，直表示相对。完成卡不占四张上限。可选山灵、田灵，分别奖励高山和成片农田。'
export default {
  engine,
  view: () => import('./View.vue'),
  landscape: true,
  hint: true,
  undo: true,
  hotseat: true,
  secrets: false,
  rules: [...flow.map(({ title, text }) => ({ title, items: [text] })), { title: '补充说明', items: [tip] }],
  guide: { goal, flow, tour: flow.slice(0, 2) },
  explain(s: State, seat: number, a: Move, viewer?: number) {
    const say = (text: string, ...at: string[]) => ({ text: '@' + seat + ' ' + text, why: tip, targets: at.map((k) => `[data-hint="${k}"]`) })
    // 所有人的版图、卡片和手里的地形都是公开的，按谁的视角都能说
    void viewer
    const i = a.at % 32, j = Math.floor(a.at / 32), animal = (id?: number) => (id === undefined ? '' : patterns[id]?.name ?? '')
    if (a.type === 'place') return say('把「' + (names[s.hand[j]!] ?? '地形') + '」放到第 ' + (i + 1) + ' 格', 'p' + i, 't' + j)
    if (a.type === 'settle') return say('把「' + animal(s.cards[seat]![j]?.id) + '」安置到第 ' + (i + 1) + ' 格', 'p' + i)
    if (a.type === 'draft') return say('取第 ' + (a.at + 1) + ' 组：' + s.stock[a.at]!.map((t) => names[t]).join('、'), 'g' + a.at)
    if (a.type === 'take') return say('收养「' + animal(s.market[a.at]) + '」', 'm' + a.at)
    if (a.type === 'spirit') return say('选择「' + animal(a.at) + '」', 'm' + (a.at - 32))
    if (a.type === 'replace') return say('换掉「' + animal(s.market[a.at]) + '」，完成回合')
    return say('完成回合')
  },
  summarize: (s: State) => ({
    breakdown: [
      ...['树', '山', '农田', '建筑', s.islands ? '岛屿' : '河流'].map((label, i) => ({
        label,
        values: s.fields.map((f) => landscape(f)[i]!),
      })),
      { label: '动物与精灵', values: s.cards.map((cards, p) => cards.reduce((n, c) => n + value(c, s.fields[p]!), 0)) },
      ...(s.wetland ? [{ label: '回湾湿地', values: s.fields.map((f) => habitats(s, f).wetland) }] : []),
      ...(s.migration ? [{ label: '迁徙廊道', values: s.fields.map((f) => habitats(s, f).migration) }] : []),
    ],
  }),
  soloSeats: [1, 2, 3, 4],
  aiDelay: () => 420,
  options: [
    { type: 'switch', key: 'islands', label: 'B 面 · 岛屿', hint: '蓝色水域分隔陆地' },
    { type: 'switch', key: 'spirits', label: '自然之灵', hint: '首回合选择山灵或田灵' },
    ...extensionFields('valley'),
  ],
} satisfies GameModule
