import type { Explained, Summary } from '../core/registry'
import type { Seat } from '../core/types'
import { GROUP_NAME, KIND_NAME, kindOf, nameOf, PAIR_EFFECT, PAIR_NAME, pairKind } from './data'
import { pointsOf, bagOf, cardsOf, DRAIN_AT, pointsIn, scoreOf, type SeaAction, type SeaState } from './rules'

/** 多了这张牌，牌面分怎么变；看不到手牌的视角里只说牌本身 */
function benefit(s: SeaState, seat: Seat, card: number): string {
  if (!s.hands[seat]?.length && s.counts[seat]) return ''
  const mine = cardsOf(s, seat), before = pointsIn(bagOf(mine)), after = pointsIn(bagOf([...mine, card]))
  if (kindOf(card) === 'mermaid') return `美人鱼按最多的颜色张数得分，集齐四张还能直接获胜${after > before ? `；现在就加 ${after - before} 分` : ''}`
  if (after > before) return `牌面分从 ${before} 变成 ${after}`
  return mine.some((id) => kindOf(id) === kindOf(card)) ? `同类的已经有了，再来一张更值钱` : `先留着${KIND_NAME[kindOf(card)]}，等着凑分`
}

export function explain(s: SeaState, seat: Seat, a: SeaAction): Explained {
  switch (a.type) {
    case 'draw':
      if (s.left === 1) return { text: '摸走牌堆最后 1 张', targets: ['.sea [data-deck]'] }
      return { text: '从牌堆摸 2 张，留 1 张', why: '弃牌堆顶的牌帮助不大，两张里挑一张更划算', targets: ['.sea [data-deck]'] }
    case 'take': {
      if (a.tide) return { text: '赶潮，依次拿两堆顶牌', why: '拿完直接结束回合，不能打对子或喊停；中途集齐四张美人鱼就当场获胜', targets: ['.sea [data-tide]'] }
      const card = s.piles[a.pile]?.at(-1)
      if (card === undefined) return { text: '从弃牌堆拿牌' }
      return { text: `拿走弃牌堆顶的${nameOf(card)}`, why: benefit(s, seat, card) || undefined, targets: [`.sea [data-pile="${a.pile}"]`] }
    }
    case 'keep': {
      const drop = s.drawn.find((id) => id !== a.card), side = a.pile === 0 ? '左边' : '右边'
      if (drop === undefined) return { text: `留下 1 张，另一张放到${side}的弃牌堆` }
      return { text: `留下${nameOf(a.card)}，把${nameOf(drop)}放到${side}的弃牌堆`, why: benefit(s, seat, a.card) || undefined, targets: [`.sea [data-drawn="${a.card}"]`, `.sea [data-pile="${a.pile}"]`] }
    }
    case 'pair': {
      const kind = pairKind(a.cards[0]!, a.cards[1]!)
      if (!kind) return { text: '打出两张牌' }
      const target = a.target ?? null, names = `${nameOf(a.cards[0]!)}和${nameOf(a.cards[1]!)}`
      const targets = [`.sea [data-pair="${kind}"]`, ...(target === null ? [] : [`.sea [data-seat="${target}"]`])]
      if (kind === 'hunt') return target === null ? { text: `打出${names}，没有能偷的对手`, targets } : { text: `打出${names}，从 @${target} 手里随机偷 1 张`, why: '对子的分数不变，还能多一张、让对手少一张', targets }
      const idle = (kind === 'fish' && !s.left) || (kind === 'crab' && !s.piles.some((p) => p.length))
      return { text: `打出${PAIR_NAME[kind]}：${idle ? '没有牌可拿，不起作用' : PAIR_EFFECT[kind]}`, why: idle ? undefined : '对子放到桌面上分数不变，还白赚一次效果，也不怕被偷', targets }
    }
    case 'dig': return { text: `从弃牌堆里挑走${nameOf(a.card)}`, why: benefit(s, seat, a.card) || undefined, targets: [`.sea [data-dig="${a.card}"]`] }
    case 'stop': return { text: '喊「立刻停」，所有人马上按牌面分结算', why: callWhy(s, seat, '见好就收，不给别人追分的机会'), targets: ['.sea [data-call="stop"]'] }
    case 'last': return s.options.xEarlyCall && pointsOf(s, seat) === 6 && !(s.counts[seat] && !s.hands[seat]?.length) ? { text: '抢先喊停，平手算输', targets: ['.sea [data-call="last"]'] } : { text: '喊「最后机会」，其他人各再走一个回合', why: callWhy(s, seat, '比过所有人就能多拿花色奖励'), targets: ['.sea [data-call="last"]'] }
    case 'end': {
      if (s.call === 'last') return { text: '结束最后一个回合，亮出手牌', targets: ['.sea [data-end]'] }
      if (!s.left) return { text: s.voids + 1 >= DRAIN_AT ? '结束回合，牌堆已空，按牌面分结算' : '结束回合，牌堆已空，本局作废', targets: ['.sea [data-end]'] }
      return { text: '结束回合', why: '没有更值得做的事，轮到下家', targets: ['.sea [data-end]'] }
    }
    case 'ready': return { text: '开始下一局', targets: ['.sea [data-ready]'] }
    case 'next': return { text: '时间到，开始下一局' }
  }
}
function callWhy(s: SeaState, seat: Seat, reason: string): string {
  if (!s.hands[seat]?.length && s.counts[seat]) return reason
  const { points, bonus } = scoreOf(cardsOf(s, seat))
  return `牌面 ${points} 分，花色奖励 ${bonus} 分。${reason}`
}

export function summarize(s: SeaState): Summary {
  const row = (label: string, key: 'pair' | 'set' | 'mult' | 'mermaid' | 'bonus') => ({ label, values: s.tally.map((t) => t[key]) })
  return { breakdown: [row(GROUP_NAME.pair, 'pair'), row(GROUP_NAME.set, 'set'), row(GROUP_NAME.mult, 'mult'), row(GROUP_NAME.mermaid, 'mermaid'), row('花色奖励', 'bonus')] }
}
