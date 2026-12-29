import type { Explained } from '../core/registry'
import type { Seat } from '../core/types'
import { cardName, COLOR_NAMES, colorOf, faceOf, isWild, topOf, type UnoAction, type UnoState } from './model'

const EFFECT: Record<string, string> = { S: '让下一位停一回合', R: '改变出牌方向', D: '让下一位摸 2 张', W: '换成你手里最多的颜色', F: '让下一位摸 4 张，并换成对你有利的颜色' }
/** viewer：复盘选了某人的视角，而这一步是别人走的。动作都是公开的，理由却说到了他手里有什么，不能带上 */
export function explain(s: UnoState, seat: Seat, a: UnoAction, viewer?: Seat): Explained {
  if (viewer !== undefined) return { text: explain(s, seat, a).text }
  switch (a.type) {
    case 'play': {
      const effect = EFFECT[faceOf(a.card)], top = topOf(s)
      const match = isWild(a.card) ? '' : colorOf(a.card) === s.color ? '颜色对得上' : faceOf(a.card) === faceOf(top) ? '牌面和顶牌相同' : ''
      return { text: `出${cardName(a.card)}${a.color ? `，变${COLOR_NAMES[a.color]}色` : ''}${a.target === undefined ? '' : `，和 @${a.target} 换手牌`}${a.uno ? '，同时喊 UNO' : ''}`, why: [match, effect].filter(Boolean).join('，') || undefined, targets: [`[data-card="${a.card}"]`] }
    }
    case 'chooseDraw': return { text:'使用留一张，私看两张', targets:['[data-deck]'] }
    case 'keep': return { text:'留一张，另一张放到牌堆底' }
    case 'draw': return { text: s.pending ? `认罚摸 ${s.pending} 张` : s.options.drawUntil ? '摸牌' : '摸一张牌', why: s.pending ? '手里没有能叠上去的牌' : '手里没有合适的牌可出', targets: ['[data-deck]'] }
    case 'pass': return { text: '留着刚摸到的牌', targets: ['.uno .acts'] }
    case 'color': return { text: `选${COLOR_NAMES[a.color]}色开局`, why: '你手里这个颜色最多', targets: [`.uno .colors .t-${a.color}`] }
    case 'challenge': return { text: '质疑变色 +4', why: '对方很可能还有同色牌可出', targets: ['.uno .acts'] }
    case 'uno': return { text: '喊 UNO', targets: ['.uno .shout'] }
    // AI 会先等真人反应；对真人来说，这正是抓人的时机
    case 'wait': case 'catch': return s.open === null ? { text: '稍等片刻' } : { text: a.type === 'wait' ? `@${s.open} 没喊 UNO，可以抓` : `抓 @${s.open}`, why: '他只剩一张却忘了喊 UNO，抓到罚摸 2 张', targets: ['.uno .grab', '.uno .catch'] }
  }
}
