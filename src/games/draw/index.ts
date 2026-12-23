import type { GameModule } from '../core/registry'
import { engine } from './engine'

export default {
  engine,
  view: () => import('./View.vue'),
  options: [
    { key: 'rounds', label: '每人画几次', type: 'select', choices: [1, 2, 3, 4].map((value) => ({ value, label: `${value} 次` })) },
    { key: 'seconds', label: '作画时间', type: 'select', choices: [60, 80, 120].map((value) => ({ value, label: `${value} 秒` })) },
  ],
  rules: [
    { title: '怎么玩', items: ['轮流当画手。画手从三个词里挑一个画出来，不能写字。', '其他人在下面输入答案抢答，同音不同字不算。', '时间过三成会公布类别，过七成会翻开一个字。'] },
    { title: '计分', items: ['猜中得 4–10 分，越早越高；第一个猜中再加 2 分。', '每有一个人猜中，画手得 4 分，最多 12 分。'] },
    { title: '画廊', items: ['每一幅画都会留到最后，结束后可以逐张保存。'] },
  ],
} satisfies GameModule
