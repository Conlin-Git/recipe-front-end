/** 解说与终局明细。explain 会拿到完整局面，也会拿到脱敏局面，只用两种都有的字段。 */
import type { Explained, Summary } from '../core/registry'
import type { Seat } from '../core/types'
import { dominoName, TERRAINS } from './data'
import { matches, cellsOf, gridOf, questName, questText, spotsFor, tallies, tally, withTile, type KdAction, type KdState, type Kingdom, type Quest, type Spot, type Tally } from './rules'

export interface Gain { points: number; notes: string[] }
/** 考题可能因为多了个皇冠而丢分，增减都要写符号 */
export const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`)
/** 放上去能多几分，分别来自哪里 */
export function gainOf(s: KdState, k: Kingdom, id: number, spot: Spot): Gain {
  const before = tally(k, s), next = tally(withTile(k, id, spot), s), notes: string[] = []
  const cells = cellsOf(spot)
  for (const realm of next.realms) {
    // 只说这块地碰到的领地；两格同属一片时只说一次
    if (!realm.points || !realm.cells.some(([r, c]) => cells.some((x) => x[0] === r && x[1] === c))) continue
    if (next.terrain[realm.kind]! > before.terrain[realm.kind]!) notes.push(`${TERRAINS[realm.kind]} ${realm.cells.length} 格 × ${realm.crowns} 冠`)
  }
  if (k.post === id) notes.unshift('驿站 ' + matches(gridOf(k, s.size), id, spot).map(v => v ? '✓' : '×').join(' ') + (next.post ? ' +6' : ''))
  const delta = (next.trade ?? 0) - (before.trade ?? 0)
  if (delta) notes.unshift('商路 ' + signed(delta))
  if (next.middle > before.middle) notes.push(`城堡居中 +${next.middle}`)
  if (next.harmony > before.harmony) notes.push(`王国圆满 +${next.harmony}`)
  s.quests?.forEach((q, i) => { const more = next.quests[i]!.points - before.quests[i]!.points; if (more) notes.push(`考题「${questName(q)}」${signed(more)}`) })
  return { points: next.total - before.total, notes }
}
/** 这块地现在放进王国，最多能多几分；放不下返回 null */
export function bestGain(s: KdState, k: Kingdom, id: number): number | null {
  const before = tally(k, s).total, all = spotsFor(gridOf(k, s.size), id).map((spot) => tally(withTile(k, id, spot), s).total - before)
  return all.length ? Math.max(...all) : null
}
/** 选了这块，下一轮第几个行动 */
export const orderOf = (s: KdState, id: number) => s.next.findIndex((x) => x.id === id) + 1

export function explain(s: KdState, seat: Seat, a: KdAction): Explained {
  const k = s.kingdoms[seat]!
  if (a.type === 'pick') {
    const best = bestGain(s, a.post ? { ...k, post: a.id } : k, a.id), rank = orderOf(s, a.id)
    return {
      text: `选 ${a.id} 号${dominoName(a.id)}${a.post ? '作驿站' : ''}`,
      why: `${best === null ? '眼下放不进王国，但能不让别人拿到' : best < 0 ? `放进王国至少要少 ${-best} 分` : best ? `放进王国最多能多 ${best} 分` : '先占住地形，以后接上皇冠就能得分'}；下一轮第 ${rank} 个行动`,
      targets: [`[data-next="${a.id}"]`],
    }
  }
  const id = s.row[s.step]?.id ?? 0
  if (a.type === 'drop') return { text: `放不下 ${id} 号地块，只好弃掉`, why: '没有一处挨着同样的地形，或者会超出边界', targets: ['[data-hand]'] }
  const { points, notes } = gainOf(s, k, id, a)
  return {
    text: `把 ${id} 号${dominoName(id)}拼进王国${points < 0 ? `，少 ${-points} 分` : points ? `，多得 ${points} 分` : ''}`,
    why: notes.length ? notes.join('，') : '眼前不得分，为后面的皇冠占好位置',
    targets: cellsOf(a).map(([r, c]) => `[data-board="${seat}"] [data-cell="${r},${c}"]`),
  }
}

/** 终局明细的行：六种地形，加上开了的房规。slot 是清点演出里记在第几项，关掉「居中」时「圆满」仍在第 7 项；note 是悬停说明 */
export function ledger(s: Pick<KdState, 'size' | 'middle' | 'harmony' | 'quests' | 'trade' | 'royal'>, t: Tally): Array<{ label: string; value: number; slot: number; note: string; quest: Quest | null }> {
  return [
    ...TERRAINS.map((label, i) => ({ label, value: t.terrain[i]!, slot: i, note: `已得 ${t.terrain[i]!} 分`, quest: null })),
    ...(s.middle ? [{ label: '居中', value: t.middle, slot: 6, note: '城堡正好在正中间，加 10 分', quest: null }] : []),
    ...(s.harmony ? [{ label: '圆满', value: t.harmony, slot: 7, note: '格子全部填满，加 5 分', quest: null }] : []),
    ...(s.trade ? [{ label: '商路', value: t.trade ?? 0, slot: 8, note: '接触至少三种其他地形的领地各加 ' + s.trade + ' 分，最多两片', quest: null }] : []),
    ...(s.royal ? [{ label: '驿站', value: t.post ?? 0, slot: 9, note: '选择列首地块时可指定一次。两格各自贴合原有同类地形加六分', quest: null }] : []),
    ...(s.quests ?? []).map((q, i) => ({ label: questName(q), value: t.quests[i]!.points, slot: 6 + i, note: `考题：${questText(q, s.size)}`, quest: q })),
  ]
}
export function summarize(s: KdState): Summary {
  const all = tallies(s), rows = all.map((t) => ledger(s, t))
  return { breakdown: [
    ...rows[0]!.map(({ label }, i) => ({ label, values: rows.map((r) => r[i]!.value) })),
    { label: '最大领地（格）', values: all.map((t) => t.largest), plain: true },
    { label: '皇冠总数', values: all.map((t) => t.crowns), plain: true },
  ] }
}
