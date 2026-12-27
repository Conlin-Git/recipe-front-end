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
  explain: (_s: State, seat: number, a: Move, viewer?: number) => ({
    text:
      viewer != null && viewer !== seat
        ? '@' + seat + ' 完成了行动'
        : '@' +
          seat +
          ' ' +
          (a.type === 'twin' ? '并蒂灯标注两盏' : a.type === 'note'
            ? '标记队友的花灯'
            : (a.type === 'bonus' ? '加彩 · ' : '') + '将第 ' + (Math.floor(a.at / 3) + 1) + ' 盏灯送往' + ['月', '梅', '鱼'][a.at % 3] + '楼'),
    why: tip,
  }),
  summarize: (s: State) => ({ breakdown: [{ label: '本局得分', values: s.scores.slice() }] }),
} satisfies GameModule
