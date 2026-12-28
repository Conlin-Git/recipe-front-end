import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import type { Move } from '../shared/round'
import { engine, type State } from './engine'

const goal = '同伴看得到你的灯。每人各有一盏月灯、梅灯、鱼灯，合力把它们送回对应灯楼。'
const play =
  '点队友的灯花一滴油给它标明图案，或点自己的灯再选灯楼。只能用标记传递图案。送对补一滴油，送错熄灭，已送出的灯保留金色记号。'
const scoring = '两盏熄灭就失败。否则送完全部灯就过关。送对得 1 分，匹配心愿得 3 分并轮换心愿。'
const tip = '记住已经送走的灯，知道两盏就能推断第三盏。'
const flow = [
  { title: '看桌面', text: goal },
  { title: '轮到你', text: play },
  { title: '结算', text: scoring },
]

export default {
  engine,
  options: extensionFields('lanterns'),
  view: () => import('./View.vue'),
  landscape: true,
  hint: true,
  undo: false,
  hotseat: false,
  secrets: true,
  rules: [...flow.map(({ title, text }) => ({ title, items: [text] })), { title: '小窍门', items: [tip] }],
  guide: { goal, flow, tour: [flow[0]!, flow[1]!] },
  explain(s: State, seat: number, a: Move, viewer?: number) {
    if (viewer != null && viewer !== seat) return { text: '@' + seat + ' 完成了行动', why: tip }
    const signs = ['月', '梅', '鱼'], i = Math.floor(a.at / 3), j = a.at % 3
    const say = (text: string, lamps: number[], ...more: string[]) => ({ text: '@' + seat + ' ' + text, why: tip, targets: [...lamps.map((k) => `[data-hint="l${k}"]`), ...more] })
    if (a.type === 'twin') { const two = [0, 1, 2].filter((k) => k !== j); return say('用并蒂灯标注 @' + i + ' 的第 ' + two.map((k) => k + 1).join('、') + ' 盏', two.map((k) => i * 3 + k)) }
    if (a.type === 'note') { const x = s.hands[i]![j]!; return say('标记 @' + i + ' 的第 ' + (j + 1) + ' 盏灯' + (signs[x] ? '「' + signs[x] + '」' : ''), [a.at]) }
    return say((a.type === 'bonus' ? '加彩 · ' : '') + '将第 ' + (i + 1) + ' 盏灯送往' + signs[j] + '楼', [seat * 3 + i], `[data-hint="h${j}"]`)
  },
  summarize: (s: State) => ({ breakdown: [{ label: '本局得分', values: s.scores.slice() }] }),
} satisfies GameModule
