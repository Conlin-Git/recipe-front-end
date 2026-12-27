import type { Explained, Summary } from '../core/registry'
import type { Seat } from '../core/types'
import { kindOf } from './poker'
import { bountyOf, handOf, type HoldemAction, type HoldemState, legal, prizeOf, STREETS, totalPot } from './rules'

/** 跟注需要的最低胜率（百分数，向上取整） */
export const needOf = (s: HoldemState, seat: Seat) => { const { owe } = legal(s, seat); return owe ? Math.ceil((owe / Math.max(1, prizeOf(s, seat))) * 100) : 0 }

/** state 可能是完整局面，也可能是脱敏后的：没有底牌时只说公开的理由 */
export function explain(s: HoldemState, seat: Seat, a: HoldemAction): Explained {
  if (a.type === 'ready') return { text: '继续，发下一手', targets: ['.hd [data-go]'] }
  if (a.type === 'next') return { text: '时间到，发下一手' }
  if (a.type === 'show') return { text: '亮出自己的底牌', targets: ['.hd [data-show]'] }
  const p = s.players[seat]
  if (!p || s.phase !== 'bet') return { text: a.type === 'fold' ? '弃牌' : '继续' }
  const l = legal(s, seat), best = handOf(s, seat), has = best ? `${s.street ? '你现在是' : '起手牌是'}${best.name}` : '', pot = totalPot(s), need = needOf(s, seat)
  const odds = l.owe ? `要跟 ${l.owe}，底池 ${pot}，胜率超过 ${need}% 才划算` : '', join = (...parts: string[]) => parts.filter(Boolean).join('；') || undefined
  // 72 赏金：底牌看不到时 prize 是 0，不会替别人说出来
  const strong = !!best && kindOf(best.score) >= 2, prize = bountyOf(s, seat), lure = prize ? `拿着 7 和 2，独赢还能多收 ${prize} 赏金` : ''
  switch (a.type) {
    case 'borrow': return { text: '借时 10 秒，下次下注少 10 秒' }
    case 'timeout': return { text: l.owe ? '超时，自动弃牌' : '超时，自动过牌' }
    case 'fold': return { text: '弃牌', why: join(odds, has && (s.street ? `${has}，不值得继续` : `${has}，偏弱`)), targets: ['.hd [data-act="fold"]'] }
    case 'check': return { text: '过牌', why: join(has, '不用花积分就能继续看'), targets: ['.hd [data-act="call"]'] }
    case 'call': return { text: `跟注 ${l.owe}${l.owe === p.stack ? '，全下' : ''}`, why: join(has, odds, lure), targets: ['.hd [data-act="call"]'] }
    case 'allin':
      if (l.max <= l.target) return { text: `跟注全下 ${p.stack}`, why: join(has, odds), targets: ['.hd [data-act="call"]'] }
      return { text: `全下 ${p.stack}`, why: join(has, strong ? '牌够大，把底池做到最大' : lure || '逼对手用全部筹码做决定'), targets: ['.hd [data-raise] .acts', '.hd [data-raise] .amount'] }
    case 'raise': {
      const size = a.to - s.high, big = size > pot
      return { text: s.high ? `加注到 ${a.to}` : `下注 ${a.to}`, why: join(has, strong ? '牌不错，让差一点的牌付钱来跟' : lure ? lure : s.street ? '给对手压力，逼走比你稍好的牌' : '主动加注，少让人便宜看翻牌', big ? '下得大，对手更难跟' : ''), targets: ['.hd [data-raise] .acts', '.hd [data-raise] .amount'] }
    }
    default: return { text: `${STREETS[s.street] ?? ''}行动` }
  }
}

export function summarize(s: HoldemState): Summary {
  const from = s.options.stack, bounty = s.stats.bounty
  return { breakdown: [
    { label: '起始筹码', values: s.players.map(() => from) },
    { label: bounty ? '底池输赢' : '净输赢', values: s.players.map((p, i) => p.stack - from - (bounty?.[i] ?? 0)) },
    ...(bounty ? [{ label: '72 赏金', values: [...bounty] }] : []),
    { label: '参与手数', values: [...s.stats.played], plain: true },
    { label: '赢下手数', values: [...s.stats.won], plain: true },
    { label: '最大一池', values: [...s.stats.top], plain: true },
  ] }
}
