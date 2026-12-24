/** 排行榜的文字：数值带单位、大厅卡片上的榜首。 */
import type { BoardMetric, Champion } from '../api/rooms'

/** 82 万、12 个牛头、5 胜 */
export const boardValue = (value: number, unit: string) => `${value.toLocaleString()} ${unit}`
const LEAD: Record<BoardMetric, string> = { high_score: '最高', low_score: '最少', wins: '最多' }
export const championText = (c: Champion) => `${LEAD[c.metric]} ${boardValue(c.score, c.unit)} · ${c.name}`
