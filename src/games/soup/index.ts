import type { GameModule } from '../core/registry'
import { engine } from './engine'

export default {
  engine,
  view: () => import('./View.vue'),
  soloSeats: [1],
  rules: [
    { title: '怎么玩', items: ['先看「汤面」：一段听上去不合常理的故事。', '轮流提能用「是」或「不是」回答的问题，AI 主持只会回答：是、不是、是也不是、与此无关。', '觉得想通了，就切到「说出真相」把完整经过讲出来，由主持人判断有没有猜中。'] },
    { title: '看汤底', items: ['实在想不出来，过半的人同意就可以直接揭晓。'] },
    { title: '小提示', items: ['先确认人物关系、时间和地点，再缩小范围；「与此无关」也是很有用的线索。'] },
  ],
} satisfies GameModule
