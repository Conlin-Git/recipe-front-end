import type { GameModule } from '../core/registry'
import { engine, type SoupAction, type SoupState } from './engine'
import { guide } from './guide'

export default {
  engine,
  view: () => import('./View.vue'),
  soloSeats: [1],
  explain: (s: SoupState, seat, a: SoupAction) => ({ text: a.type === 'pick' ? `端上《${a.puzzle.title}》` : a.type === 'line' ? `${a.line.guess ? '推理' : '问'}「${a.line.question}」：${a.line.label}` : a.type === 'gone' ? '不在桌上的人算同意看汤底' : a.type === 'giveup' ? (s.giveup.includes(seat) ? '决定再想想' : '想看汤底') : '揭晓汤底' }),
  guide,
  rules: [
    { title: '怎么玩', items: ['先看「汤面」：一段听上去不合常理的故事。', '轮流提能用「是」或「不是」回答的问题，AI 主持只会回答：是、不是、是也不是、与此无关。', '觉得想通了，就切到「说出真相」把完整经过讲出来，由主持人判断有没有猜中。'] },
    { title: '看汤底', items: ['实在想不出来，过半的人同意就可以直接揭晓。', '已经走了的人不算在内，掉线的等 45 秒。在桌上的人还是要过半才行。'] },
    { title: '小提示', items: ['先确认人物关系、时间和地点，再缩小范围；「与此无关」也是很有用的线索。', '一次只问一件事，问题越具体，回答越有用。', '每隔几问就把已知的事实串一遍，看看缺哪一环。'] },
  ],
} satisfies GameModule
