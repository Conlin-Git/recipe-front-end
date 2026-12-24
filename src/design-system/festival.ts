/** 节日与节气彩蛋：农历用浏览器自带的历法换算，冬至按节气公式算，都不联网、不带数据表。 */
export type Festival = 'midautumn' | 'solstice' | 'eve' | 'newyear'

let lunar: Intl.DateTimeFormat | null | undefined
/** 农历几月几日；个别旧浏览器不支持农历时返回 null，彩蛋不出现 */
function lunarOf(date: Date): { month: number; day: number; leap: boolean } | null {
  if (lunar === undefined) {
    try { lunar = new Intl.DateTimeFormat('en-u-ca-chinese', { month: 'numeric', day: 'numeric' }) } catch { lunar = null }
  }
  const parts = lunar?.formatToParts(date)
  const text = parts?.find((p) => p.type === 'month')?.value, day = Number(parts?.find((p) => p.type === 'day')?.value)
  if (!text || !day) return null
  return { month: parseInt(text, 10), day, leap: /bis/i.test(text) }
}
/** 21 世纪的冬至：12 月 21 或 22 日，个别年份差一天 */
export function solsticeDay(year: number) {
  const y = year % 100
  return Math.floor(y * 0.2422 + 21.94) - Math.floor(y / 4) - (year === 2021 ? 1 : 0)
}

export function festivalOf(date = new Date()): Festival | null {
  if (date.getMonth() === 11 && date.getDate() === solsticeDay(date.getFullYear())) return 'solstice'
  const today = lunarOf(date)
  if (!today || today.leap) return null
  if (today.month === 8 && today.day === 15) return 'midautumn'
  // 正月初一到初七
  if (today.month === 1 && today.day <= 7) return 'newyear'
  // 除夕是腊月最后一天，二十九或三十都可能，看明天是不是初一
  const next = lunarOf(new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 12))
  return today.month === 12 && next?.month === 1 && next.day === 1 ? 'eve' : null
}

/** 23:00–04:00 夜猫子模式 */
export const isNight = (date = new Date()) => date.getHours() >= 23 || date.getHours() < 4
