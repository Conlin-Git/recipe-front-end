/** 把数据翻译成给玩家看的中文：牌面效果、奇迹效果、付款明细。 */
import { COLOR_NAME, LINKS, RES, SCI, type Card, type GuildId, type Wonder } from './data'
import type { Quote } from './rules'

export const resText = (list: readonly number[]) => list.flatMap((n, r) => (n ? [`${RES[r]}×${n}`] : [])).join('、')
const PER = { brown: '每张原料牌', gray: '每张加工牌', red: '每张军事牌', yellow: '每张商业牌（含自己）', wonder: '每座已建成的奇迹' } as const
const GUILD: Record<GuildId, string> = {
  trade: '看商业牌较多的一方：每张立刻得 1 金，终局 1 分',
  ships: '看原料牌加加工牌较多的一方：每张立刻得 1 金，终局 1 分',
  judges: '看民政牌较多的一方：每张立刻得 1 金，终局 1 分',
  science: '看科技牌较多的一方：每张立刻得 1 金，终局 1 分',
  tactics: '看军事牌较多的一方：每张立刻得 1 金，终局 1 分',
  builders: '看建成奇迹较多的一方：终局每座 2 分',
  lenders: '看金币较多的一方：终局每 3 金 1 分',
}
const ANY = { raw: '木材、泥砖、石料每次任选一份', fine: '玻璃、纸张每次任选一份' } as const

export function cardEffect(c: Card): string {
  const parts: string[] = []
  if (c.makes) parts.push(`产出${resText(c.makes)}`)
  if (c.any) parts.push(ANY[c.any])
  if (c.fixed.length) parts.push(`买${c.fixed.map((r) => RES[r]).join('和')}固定每份 1 金`)
  if (c.shield) parts.push(`${c.shield} 面盾`)
  if (c.sci !== null) parts.push(`科技符号「${SCI[c.sci]}」`)
  if (c.gain) parts.push(`立刻得 ${c.gain} 金`)
  if (c.per) parts.push(`${PER[c.per.of]}立刻得 ${c.per.coins} 金`)
  if (c.guild) parts.push(GUILD[c.guild])
  if (c.points) parts.push(`${c.points} 分`)
  if (c.link) parts.push(`带「${LINKS[c.link]}」标记，以后可免费连锁`)
  return parts.join('，')
}
export function costText(c: { coins?: number; cost: readonly number[] }): string {
  return [c.coins ? `${c.coins} 金` : '', resText(c.cost)].filter(Boolean).join('、') || '免费'
}
export const cardTip = (c: Card) => `${c.name} · ${COLOR_NAME[c.color]}|${cardEffect(c)}。造价：${costText(c)}${c.from ? `；有「${LINKS[c.from]}」标记时免费` : ''}`

export function wonderEffect(w: Wonder): string {
  const parts: string[] = []
  if (w.act === 'raze-brown') parts.push('毁掉对手一张原料牌')
  if (w.act === 'raze-gray') parts.push('毁掉对手一张加工牌')
  if (w.act === 'library') parts.push('从没用上的发展标记里抽 3 个，选 1 个')
  if (w.act === 'revive') parts.push('从弃牌里免费建造一张')
  if (w.shield) parts.push(`${w.shield} 面盾`)
  if (w.any) parts.push(ANY[w.any])
  if (w.gain) parts.push(`得 ${w.gain} 金`)
  if (w.drain) parts.push(`对手失去 ${w.drain} 金`)
  if (w.points) parts.push(`${w.points} 分`)
  if (w.again) parts.push('再动一次')
  return parts.join('，')
}
export const wonderTip = (w: Wonder) => `${w.name}|${wonderEffect(w)}。造价：${resText(w.cost)}`

/** 付款明细：「造价 3 金，买泥砖×2（每份 3 金）」。cost 是资源造价，用来区分「不需要资源」和「资源自给」 */
export function payText(q: Quote, cost?: readonly number[]): string {
  if (q.credit) return '造价 ' + q.coins + ' 金，购料 ' + (q.trade + q.credit) + ' 金，备料抵 ' + q.credit + ' 金'
  if (q.free) return '连锁免费'
  if (cost && !cost.some((n) => n)) return q.coins ? `造价 ${q.coins} 金` : '没有造价'
  const bought = q.buy.flatMap((n, r) => (n ? [`${RES[r]}×${n}（每份 ${q.prices[r]} 金）`] : []))
  if (!bought.length) return q.coins ? `造价 ${q.coins} 金，资源自给` : '资源自给，不用花钱'
  return `${q.coins ? `造价 ${q.coins} 金，` : ''}买${bought.join('、')}`
}
