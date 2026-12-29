import type { Explained, Summary } from '../core/registry'
import type { Seat } from '../core/types'
import { unlocated } from './belief'
import { BARON, COUNTESS, GUARD, KING, MAID, nameOfCard, PRIEST, PRINCE, PRINCESS } from './data'
import { type LoveAction, type LoveState, mustCountess, type Move, needsTarget, sumOf, targetsOf } from './rules'

export function explain(s: LoveState, seat: Seat, a: LoveAction): Explained {
  if (a.type === 'ready') return { text: '开始下一局', targets: ['.ll .recap footer button'] }
  if (a.type === 'next') return { text: '时间到，开始下一局' }
  const card = a.card, target = a.target ?? null, name = nameOfCard(card)
  const targets = [`.ll .hand [data-card="${card}"]`, ...(target === null ? [] : [`.ll [data-seat="${target}"]`])]
  const known = target === null || target === seat ? null : s.known[seat]?.[target] ?? null
  // 观战视角里没有手牌，理由就只说牌本身
  const hand = s.players[seat]?.hand ?? [], at = hand.indexOf(card), kept = at < 0 ? null : hand[1 - at] ?? null
  const blocked = needsTarget(card) && !targetsOf(s, seat, card).some((t) => t !== seat)
  if (needsTarget(card) && target === null) return { text: `打出${name}，没有可选的目标，不起作用`, why: '其他人都被侍女保护着，正好安全地打掉它', targets }
  switch (card) {
    case GUARD: {
      const guess = a.guess ?? PRINCESS, left = unlocated(s, seat)[guess] ?? 0
      return { text: `用卫兵猜 @${target} 是${nameOfCard(guess)}${a.second ? '或' + nameOfCard(a.second) + '，公开留牌' : ''}`, why: known === guess ? '你知道他手里就是这张' : `${nameOfCard(guess)}还有 ${Math.max(0, left)} 张没露面，${s.players[target!]!.pile.length ? '结合他打过的牌来看可能性大' : '他还没出过牌，先挑容易猜中的'}`, targets }
    }
    case PRIEST: return { text: `用神父看 @${target} 的手牌`, why: '看清他手里的牌，下回合就能用卫兵、男爵或王子对付他', targets }
    case BARON: return { text: `用男爵和 @${target} 比手牌`, why: known !== null && kept !== null && kept > known ? `你知道他手里是${nameOfCard(known)}，比你的${nameOfCard(kept)}小` : kept !== null && kept >= PRINCE ? `你留着的${nameOfCard(kept)}点数够大，赢面不小` : '另一张更不适合现在打出', targets }
    case MAID: return a.scout ? { text:'放弃保护，私看牌堆顶', targets } : { text: '打出侍女，下个回合前不能被选中', why: '先保住手里这张牌', targets }
    case PRINCE:
      if (target === seat) return { text: '用王子让自己弃牌重摸', why: blocked ? '其他人都被侍女保护着，王子只能对自己用' : '手里这张点数小，换一张碰碰运气', targets }
      return { text: `用王子让 @${target} 弃掉手牌重摸`, why: known === PRINCESS ? '你知道他手里是公主，弃掉就出局' : '打乱他的手牌，碰上公主还能直接让他出局', targets }
    case KING: return { text: `用国王和 @${target} 交换手牌`, why: known !== null ? `你知道他手里是${nameOfCard(known)}` : '用手里的牌换一张，之后你会知道他拿着什么', targets }
    case COUNTESS: return { text: '打出女伯爵', why: mustCountess(hand) ? '手里有国王或王子，必须打出女伯爵' : '打出没有效果，还能让别人以为你拿着国王或王子', targets }
    default: return { text: '打出公主，自己出局', targets }
  }
}

/** 一步行动的结果，写进「最近行动」。name 把座位换成名字 */
export function outcome(m: Move, name: (seat: Seat) => string): string {
  if (needsTarget(m.card) && m.target === null) return '没有可选目标，无效果'
  const t = m.target === null ? '' : m.target === m.seat ? '自己' : name(m.target)
  switch (m.card) {
    case GUARD: return `${m.shown ? '亮出' + nameOfCard(m.shown) + '，' : ''}猜${t}是${nameOfCard(m.guess!)}${m.second ? '或' + nameOfCard(m.second) : ''}，${m.hit ? '猜中了' : '没猜中'}`
    case PRIEST: return `看了${t}的手牌`
    case BARON: return m.loser === null ? `和${t}比牌，点数相同` : `和${t}比牌，${name(m.loser)}出局`
    case MAID: return m.scout ? '放弃保护并私看牌堆顶' : '下回合前不能被选'
    case PRINCE: return `让${t}弃掉${nameOfCard(m.drop!)}${m.drop === PRINCESS ? '，出局' : '，重摸一张'}`
    case KING: return `和${t}交换手牌`
    case COUNTESS: return '没有效果'
    default: return '公主离手，出局'
  }
}

export function summarize(s: LoveState): Summary {
  const row = (label: string, pick: (seat: Seat) => number, plain = false) => ({ label, values: s.players.map((_, i) => pick(i)), ...(plain ? { plain } : {}) })
  // 徽章按得来的方式分行，这一场没出现过的方式不列
  const ways = [row('其余全部出局', (i) => s.gains[i]!.last), row('局末点数最大', (i) => s.gains[i]!.high), row('同点比弃牌和', (i) => s.gains[i]!.sum), row('完全相同都得', (i) => s.gains[i]!.tie)]
  return { breakdown: [
    ...ways.filter((r) => r.values.some(Boolean)),
    row('让对手出局', (i) => s.kills[i]!, true),
    row('最后一局弃牌和', (i) => s.recap?.sums[i] ?? sumOf(s.players[i]!), true),
  ] }
}
