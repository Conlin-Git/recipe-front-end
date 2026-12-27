import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import { HINT_PERCENT, drawerOf, engine, type DrawAction, type DrawState } from './engine'
import { guide } from './guide'

export default {
  engine,
  view: () => import('./View.vue'),
  busy: (s: DrawState) => (s.phase === 'draw' ? { [drawerOf(s)]: '正在画' } : {}),
  options: [
    { key: 'rounds', label: '每人画几次', type: 'select', choices: [1, 2, 3, 4].map((value) => ({ value, label: `${value} 次` })) },
    { key: 'seconds', label: '作画时间', type: 'select', choices: [60, 80, 120].map((value) => ({ value, label: `${value} 秒` })) },
    ...extensionFields('draw'),
  ],
  explain: (s: DrawState, _seat, a: DrawAction) => ({ text: a.type === 'choose' ? `选了「${s.choices[a.index]?.text ?? ''}」来画` : a.type === 'guess' ? `猜「${a.text}」` : a.type === 'assist' ? '画手求援，提前公开提示' : a.type === 'giveup' ? '跳过这一幅' : a.type === 'away' ? '暂时离开' : '时间到' }),
  guide,
  rules: [
    { title: '怎么玩', items: ['轮流当画手。画手从三个词里挑一个画出来，不能写字。', '其他人在下面输入答案抢答，同音不同字不算。', '画手可以跳过这一幅；他中途走了也会自动跳过，直接公布答案换下一位。', `用时达到 ${HINT_PERCENT.category}% 公布类别，达到 ${HINT_PERCENT.char}% 时多字词翻开一个字。`] },
    { title: '计分', items: ['猜中得 4–10 分，越早越高；第一个猜中再加 2 分。', '每有一个人猜中，画手得 4 分，最多 12 分。'] },
    { title: '画廊', items: ['每幅非空画作揭晓后在本机留存，结束时可逐张保存。仅缓存最近一桌，容量有限，换桌或超过一天后清理。'] },
    { title: '小技巧', items: ['先画轮廓再加细节，越早有人猜中，大家的分都越高。', '词太难可以先画相关的东西，比如「消防员」先画火和水管。', '画手不能写字、写拼音或写数字，那样就没意思了。'] },
  ],
} satisfies GameModule
