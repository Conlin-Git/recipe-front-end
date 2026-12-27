import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import { engine, type SoupAction, type SoupState } from './engine'
import { guide } from './guide'

export default {
  engine,
  options: [...extensionFields('soup')],
  view: () => import('./View.vue'),
  soloSeats: [1],
  explain: (s: SoupState, seat, a: SoupAction) => ({ text: a.type === 'pick' ? `端上《${a.puzzle.title}》` : a.type === 'line' ? `${a.line.guess ? '推理' : '问'}「${a.line.question}」：${a.line.label}` : a.type === 'gone' ? '更新在座人数和有效票数' : a.type === 'giveup' ? (s.giveup.includes(seat) && !s.gone?.includes(seat) ? '决定再想想' : '想看汤底') : '揭晓汤底' }),
  guide,
  rules: [
    { title: '怎么玩', items: ['先看「汤面」：一段听上去不合常理的故事。', '轮流提能用「是」或「不是」回答的问题，AI 主持只会回答：是、不是、是也不是、与此无关。联机由裁判按内置关键点判定，换一种表达可能得到不同结果。', '觉得想通了，就切到「说出真相」把完整经过讲出来，由主持人判断有没有猜中。'] },
    { title: '看汤底', items: ['在座玩家过半同意才揭晓，单人玩时点一次即可。', '离席、托管或掉线超过 45 秒的玩家不计入人数，已投的票也作废。回到桌上后可以重新投票。'] },
    { title: '小提示', items: ['先确认人物关系、时间和地点，再缩小范围；「与此无关」也是很有用的线索。', '一次只问一件事，问题越具体，回答越有用。', '每隔几问就把已知的事实串一遍，看看缺哪一环。'] },
  ],
} satisfies GameModule
