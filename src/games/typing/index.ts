import type { GameModule } from '../core/registry'
import { engine } from './engine'
import { MODES } from './texts'

export default {
  engine,
  view: () => import('./View.vue'),
  options: [
    { key: 'mode', label: '内容', type: 'select', choices: MODES },
    { key: 'seconds', label: '时长', type: 'select', choices: [30, 60].map((value) => ({ value, label: `${value} 秒` })) },
  ],
  rules: [
    { title: '怎么比', items: ['倒数结束后两个人打同一段文字，时间到自动交卷，正确字数多的人赢。', '紫色竖线是对手现在的位置。打错了可以退格改，不改也能继续。'] },
    { title: '计速', items: ['古诗词按每分钟正确的字数算；代码按每 5 个字符算一个词（WPM）。', '中文输入法上屏以后才判定，选字过程不算错。'] },
  ],
} satisfies GameModule
