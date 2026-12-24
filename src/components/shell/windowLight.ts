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
