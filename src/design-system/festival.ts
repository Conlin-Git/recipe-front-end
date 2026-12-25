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

/**
 * 过年的那套装扮穿哪几天，含头含尾，按本机日期；first 是正月初一。日子由站长定，到了下一年在这里加一行。
 * 初一要写明，不能靠浏览器算：2027 年的朔在 2 月 6 日 23:56，浏览器的近似历法会错算到 7 日，除夕就晚了一天。
 */
export const SPRING_DAYS = [{ from: '2027-02-04', to: '2027-02-15', first: '2027-02-06' }]
const keyOf = (date: Date, shift = 0) => { const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + shift, 12); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-') }
/** 装扮期间算哪个节：初一之前算除夕，之后算新年；不在期间返回 null */
export function springOf(date = new Date()): 'eve' | 'newyear' | null {
  const day = keyOf(date), span = SPRING_DAYS.find((s) => day >= s.from && day <= s.to)
  return span ? (day < span.first ? 'eve' : 'newyear') : null
}

export function festivalOf(date = new Date()): Festival | null {
  // 写明了初一的那年照写明的来：前一天是除夕，之后七天是新年
  const day = keyOf(date), span = SPRING_DAYS.find((s) => day >= s.from && day <= s.to)
  if (span) return keyOf(date, 1) === span.first ? 'eve' : day >= span.first && keyOf(date, -6) <= span.first ? 'newyear' : null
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
