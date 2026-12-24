/** 窗外的光：按本机时间算出一格窗影落在哪、斜多少、什么颜色。纯函数，不看位置、不联网。 */
type Rgb = [number, number, number]
export interface Light {
  /** 离左边多远，占屏宽的百分比：太阳东升西落，窗影从左慢慢移到右 */
  x: number
  /** 倾斜角度（度）和拉长的倍数：早晚太阳低，影子又斜又长 */
  skew: number
  stretch: number
  color: Rgb
  /** 浅色和深色主题下各用多淡 */
  light: number
  dark: number
}

const SUNRISE = 5.5, SUNSET = 18.75
/** 白天的颜色和浓淡：清晨蜜桃、上午鹅黄、正午暖白、午后浅金、黄昏橘 */
const DAY: Array<[at: number, color: Rgb, light: number, dark: number]> = [
  [0, [255, 216, 180], 0, 0],
  [0.08, [255, 222, 190], 0.33, 0.048],
  [0.28, [255, 243, 214], 0.55, 0.042],
  [0.5, [255, 252, 240], 0.7, 0.04],
  [0.74, [255, 239, 203], 0.5, 0.042],
  [0.92, [255, 208, 162], 0.27, 0.05],
  [1, [255, 190, 140], 0, 0],
]
const mix = (a: number, b: number, k: number) => a + (b - a) * k

export function lightAt(date: Date): Light | null {
  const hour = date.getHours() + date.getMinutes() / 60
  if (hour > SUNRISE && hour < SUNSET) {
    const p = (hour - SUNRISE) / (SUNSET - SUNRISE), i = DAY.findIndex(([at]) => at >= p), a = DAY[i - 1]!, b = DAY[i]!, k = (p - a[0]) / (b[0] - a[0]), low = Math.abs(p - 0.5) * 2
    return { x: mix(4, 56, p), skew: mix(-30, 14, p), stretch: 0.84 + low * 0.36, color: a[1].map((v, n) => Math.round(mix(v, b[1][n]!, k))) as Rgb, light: mix(a[2], b[2], k), dark: mix(a[3], b[3], k) }
  }
  // 夜里只在深色下留一格很淡的月光：浅色宣纸上看不出月光，只会像一块脏
  const night = ((hour - 19.5 + 24) % 24) / 9.5
  return night <= 1 ? { x: mix(10, 50, night), skew: mix(-26, 10, night), stretch: 1, color: [214, 226, 232], light: 0, dark: 0.045 * Math.min(1, Math.sin(night * Math.PI) * 2.4) } : null
}

export type Sky = 'sun' | 'rain' | 'moon'
/** 冷一点、暗一点：雨天和手动选的月夜 */
const RAIN: Rgb = [186, 200, 212], MOON: Rgb = [204, 217, 232]
/**
 * 窗外是什么天、光落成什么样。auto 跟着时间走，和 lightAt 一样；手动选了就按选的来，白天也能看月亮。
 * wet 是正放着雨声：自动时跟着下雨。
 */
export function skyAt(pref: 'auto' | Sky, wet: boolean, date: Date): { sky: Sky; light: Light | null } {
  const hour = date.getHours() + date.getMinutes() / 60, day = hour > SUNRISE + 0.8 && hour < SUNSET - 0.8
  const like = (h: number) => { const d = new Date(date); d.setHours(Math.floor(h), (h % 1) * 60, 0, 0); return lightAt(d)! }
  if (pref === 'rain' || (pref === 'auto' && wet)) return { sky: 'rain', light: { ...(day ? lightAt(date)! : like(10)), color: RAIN, light: 0.42, dark: 0.07 } }
  if (pref === 'moon') return { sky: 'moon', light: { ...like(23), color: MOON, light: 0.46, dark: 0.075 } }
  if (pref === 'sun') return { sky: 'sun', light: day ? lightAt(date) : like(10) }
  return { sky: hour > SUNRISE && hour < SUNSET ? 'sun' : 'moon', light: lightAt(date) }
}
