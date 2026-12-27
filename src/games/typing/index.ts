import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import { engine, type TypingAction, type TypingState } from './engine'
import { MODES } from './texts'
import { guide } from './guide'

export default {
  engine,
  view: () => import('./View.vue'),
  attended: true,
  options: [
    { key: 'mode', label: '内容', type: 'select', choices: MODES },
    { key: 'seconds', label: '时长', type: 'select', choices: [30, 60].map((value) => ({ value, label: `${value} 秒` })) },
    ...extensionFields('typing'),
  ],
  explain: (s: TypingState, _seat, a: TypingAction) => ({ text: a.type === 'batch' ? '已确认输入进度' : s.options.xBlindSec ? '已交卷' : `交卷，打对 ${a.correct} 个字` }),
  guide,
  rules: [
    { title: '怎么比', items: ['倒数结束后两个人打同一段文字，时间到自动交卷，正确字数多的人赢。', '粉色竖线是对手现在的位置。打错了可以退格改，不改也能继续。'] },
    { title: '计速', items: ['古诗词按每分钟正确的字数算；代码按每 5 个字符算一个词（WPM）。', '中文输入法上屏以后才判定，选字过程不算错。按题面复算分段输入，错字只记为占位符。断线超时按最后确认的记录交卷。'] },
    { title: '小技巧', items: ['先求准再求快：改错要多按好几下，比慢一点更吃亏。', '眼睛看后面两三个字，手上不停。', '正确字数相同算平手。'] },
  ],
} satisfies GameModule
