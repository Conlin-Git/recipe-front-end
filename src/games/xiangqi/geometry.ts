/** 棋盘版面尺寸，1 格 = 100。底图和棋子的定位共用这一份，两边才对得齐。 */
export interface Geometry { ox: number; oy: number; width: number; height: number }
const ox = 58, width = 916
/** 上下留边写路数；地方不够时去掉路数，把高度让给格子 */
const ROOMY: Geometry = { ox, oy: 98, width, height: 1096 }
const SLIM: Geometry = { ox, oy: 58, width, height: 1016 }
export const geometry = (slim: boolean) => (slim ? SLIM : ROOMY)
/** 竖排、横排的分界，和 View.vue 里的容器查询一致 */
export const WIDE = 21 / 20
/** 竖排时棋盘以外的几行一共要多高 */
export const CHROME = 142
/** 放不下路数了没有 */
export const cramped = (w: number, h: number) => (w / h >= WIDE ? h < 420 : (w * ROOMY.height) / width + CHROME > h)
