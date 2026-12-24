/** 探险牌插画的矢量兜底：viewBox 64×64 的 SVG 片段。内容是本文件里的常量，可以安全地用 v-html 插入。 */
import type { Trap } from './rules'

const p = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`
const l = (d: string, stroke: string, w = 2, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`
const c = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`
const e = (x: number, y: number, rx: number, ry: number, fill: string, more = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`
const r = (x: number, y: number, w: number, h: number, fill: string, rx = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"/>`
const shade = e(32, 57, 22, 3.6, '#211b16', 'opacity=".2"')

/** 蛇身：外圈深色、中间主色、背上一条亮纹 */
const SNAKE = 'M15 50c10 6 34 5 35-3 1-7-13-7-20-8-9-1-15-4-13-11 2-6 12-7 18-5'
/** 一条蜘蛛腿，side 为 1 或 -1 */
const leg = (side: number, y: number, rise: number, reach: number, drop: number) => `M${32 + side * 7} ${y}L${32 + side * reach} ${y - rise}L${32 + side * (reach + 6)} ${y + drop}`
const LEGS = [1, -1].map((s) => leg(s, 34, 14, 17, -2) + leg(s, 37, 8, 20, 6) + leg(s, 40, 1, 20, 14) + leg(s, 43, -5, 15, 15)).join('')
const RAYS = Array.from({ length: 16 }, (_, i) => `<path d="M32 4l3.2 10h-6.4Z" fill="${i % 2 ? '#c4821a' : '#f6d365'}" stroke="#211b16" stroke-width="1.1" stroke-linejoin="round" transform="rotate(${i * 22.5} 32 31)"/>`).join('')

export const TRAP_ART: Record<Trap, string> = {
  snake: shade + l(SNAKE, '#211b16', 11) + l(SNAKE, '#5a9a6a', 8) + l(SNAKE, '#bcd9a0', 2, 'stroke-dasharray="1 6"')
    + p('M33 14c7-3 17 0 19 7 1 4-2 7-7 7-6 1-13 0-15-4-1-4 0-8 3-10Z', '#5a9a6a', 'stroke="#211b16" stroke-width="1.9"') + p('M35 15.6c5-2 11-.6 14 3-5-1.6-10-1.4-14-.6Z', '#bcd9a0')
    + e(42, 19.6, 2.8, 3, '#f6d365') + e(42.6, 19.6, 0.9, 2.6, '#211b16') + l('M52 24l6 1.6M58 25.600l3-2M58 25.600l2.400 3', '#d94a2b', 1.6) + l('M34 25.6c5 1.6 11 1.6 16-.6', '#211b16', 1.3) + p('M44 26l1.4 4 1.4-4Z', '#fffdf7'),
  spider: l('M32 2v19M4 6l56 52M60 6 4 58M2 32h60', '#fffdf7', 0.8, 'opacity=".22"') + l('M32 12 50 20 56 32 50 46 32 54 14 46 8 32 14 20Z', '#fffdf7', 0.8, 'opacity=".22"') + l(LEGS, '#211b16', 4.4) + l(LEGS, '#8a5a7c', 2)
    + e(32, 44, 12, 12.6, '#6e4763', 'stroke="#211b16" stroke-width="1.5"') + p('M32 36l4.600 6-4.600 5-4.600-5ZM32 47l4 5-4 3.600-4-3.600Z', '#d94a2b') + e(28, 38, 3, 2, '#fffdf7', 'opacity=".2"')
    + e(32, 28, 7.6, 7, '#835a78', 'stroke="#211b16" stroke-width="1.5"') + c(29, 27, 1.9, '#f6b08a') + c(35, 27, 1.9, '#f6b08a') + c(26.6, 24.4, 1.1, '#f6b08a') + c(37.4, 24.4, 1.1, '#f6b08a') + l('M29.600 33.600l-1 4M34.400 33.600l1 4', '#f3ecde', 1.6),
  mummy: shade + p('M12 58c0-12 5-16 11-18h18c6 2 11 6 11 18Z', '#cdb98f', 'stroke="#211b16" stroke-width="1.9"') + l('M15 48l33 6M17 54l22-9M40 42l9 8', '#98835d', 1.6)
    + p('M32 5c10 0 16 7 16 17 0 12-6 21-16 21s-16-9-16-21C16 12 22 5 32 5Z', '#f1e6cb', 'stroke="#211b16" stroke-width="1.9"')
    + p('M18 19.600c8 2.400 20 2.400 28 0l1 8.600c-9 3-21 3-30 0Z', '#3a2a20') + c(25.6, 24.6, 3, '#f6d365') + c(38.4, 24.6, 3, '#f6d365') + c(25.6, 24.6, 1.2, '#fffdf7') + c(38.4, 24.6, 1.2, '#fffdf7')
    + l('M20 12c8 4 17 4 25-1M17 17c9 2 20 2.600 30-.6M18 31c9 3 20 2 29-2M21 37c8 2 16 1 22-3M26 6.600c5 2.400 10 3 15 2', '#b9a57c', 1.6) + p('M44 31c5 2 8 7 7 13l-4-2c0-4-2-7-5-8Z', '#f1e6cb', 'stroke="#211b16" stroke-width="1.3"'),
  rock: l('M12 4v11M24 2v7M44 3v8M55 5v13', '#fffdf7', 1.6, 'opacity=".35"') + shade
    + p('M20 18l14-6 13 5 5 13-6 13-15 4-13-6-4-12Z', '#a8957b', 'stroke="#211b16" stroke-width="2"') + p('M20 18l14-6 13 5-9 7-13 2Z', '#d3c4a8') + p('M38 24l9-7 5 13-6 13-6-7Z', '#836f59') + p('M25 26l13-2 2 12-9 11-13-6Z', '#bba88b') + l('M30 27l3 6-4 4 3 5M41 22l3 6', '#4a3c2e', 1.4)
    + p('M6 47l7-5 8 3 2 8-6 5H8Z', '#96836a', 'stroke="#211b16" stroke-width="1.9"') + p('M6 47l7-5 8 3-6 4Z', '#c7b698') + p('M44 51l8-4 7 4 1 6-14 1Z', '#96836a', 'stroke="#211b16" stroke-width="1.9"') + p('M44 51l8-4 7 4-7 2Z', '#c7b698') + p('M29 53l5-2 4 3-2 4h-6Z', '#836f59', 'stroke="#211b16" stroke-width="1.3"'),
  fire: shade + p('M32 3c3 10 17 15 19 31 1.400 13-7 24-19 24S11.600 48 13 35c.8-7 5-10 7-16 2 3 3 5 3 8 5-5 8-13 9-24Z', '#d94a2b', 'stroke="#211b16" stroke-width="1.9" stroke-linejoin="round"')
    + p('M33 17c1 8 11 13 11.600 23C45 50 39 56 32 56s-13-6-12.600-14c.3-5 3-7 4.600-11 1.600 2 2.400 3.600 2.600 6 3.400-4 6-11 6.400-20Z', '#ef8f52') + p('M33 32c.6 5 6.600 8 6.600 14.600C39.600 52 36 55.600 32 55.600s-7.600-3.400-7.600-8c0-4 2-5.600 3-8 1.200 1.200 1.800 2.400 2 4 2-3 3.400-7 3.600-11.600Z', '#f6c65a') + p('M32 45c.4 3 3 4 3 7 0 2-1.400 3.600-3 3.600s-3-1.400-3-3.400c0-2.600 2.600-4 3-7.200Z', '#fff6dc')
    + c(12, 20, 1.5, '#e6954a') + c(53, 17, 1.7, '#e6954a') + c(49, 9, 1.1, '#f6d365') + c(18, 9, 1.1, '#f6d365'),
}

export const GEM_ART = shade + p('M17 12h30l13 15-28 30L4 27Z', '#2f8a6c') + p('M17 12h30l-6 15H23Z', '#bfe3d0') + p('M17 12 4 27h19Z', '#7cc4a5') + p('M47 12l13 15H41Z', '#5fb08f') + p('M23 27h18l-9 30Z', '#4fa584') + p('M23 27l9 30L4 27Z', '#3b8d6e') + p('M41 27h19L32 57Z', '#2d7353')
  + p('M22 15h12l-3 8H20Z', '#fffdf7', 'opacity=".6"') + l('M17 12h30l13 15-28 30L4 27Z', '#211b16', 2) + l('M4 27h56M23 27l9 30 9-30M17 12l6 15M47 12l-6 15', '#211b16', 0.9, 'opacity=".6"') + l('M54 6v7M50.500 9.500h7M9 12v5M6.500 14.500h5', '#fffdf7', 1.4, 'opacity=".85"')

const GOLD = '#e9b44c', DEEP = '#8f5c0d', LIGHT = '#fbe7ad', LINE = 'stroke="#211b16" stroke-width="1.9" stroke-linejoin="round"'
/** 顺序与 RELIC_NAME 一致：太阳金盘、羽蛇金像、翡翠面具、黄金羊驼、月亮圣杯 */
export const RELIC_ART = [
  shade + RAYS + `<circle cx="32" cy="31" r="17.500" fill="${GOLD}" ${LINE}/>` + `<circle cx="32" cy="31" r="13.600" fill="none" stroke="${DEEP}" stroke-width="1.4" stroke-dasharray="2 2.200"/>` + e(26, 29, 3.2, 2.4, '#211b16') + e(38, 29, 3.2, 2.4, '#211b16') + c(26.6, 28.6, 0.9, LIGHT) + c(38.6, 28.6, 0.9, LIGHT) + p('M32 29l2.800 6.400h-5.600Z', DEEP) + r(26, 37.6, 12, 3.4, '#211b16', 1) + l('M30 37.600v3.400M34 37.600v3.400', LIGHT, 0.9) + l('M21 23c3-3.600 6.600-5 10-5.400', '#fffdf7', 1.8, 'opacity=".7"'),
  shade + p('M16 50h32v7H16Z', DEEP, LINE) + p('M20 45h24v5H20Z', GOLD, LINE) + p('M24 46c-6-8-3-14 5-17 5-2 6-5 3-8l12-2c5 8 1 15-6 18-4 2-3 5 2 9Z', GOLD, LINE) + [0, 1, 2, 3].map((i) => p(`M${27 - i * 3.4} ${16 + i * 4.6}l-11 ${i * 2.4 - 7} 2 9Z`, ['#4f9d7c', '#d94a2b', '#4f9d7c', '#d94a2b'][i]!, 'stroke="#211b16" stroke-width="1"')).join('')
    + p('M23 12c7-7 21-6 28 1l4 7-9 2 5 4c-9 4-22 3-27-3-3-4-3-8-1-11Z', GOLD, LINE) + p('M46 22l1.600 3.600 1.900-3.300Z', '#fffdf7') + c(37, 14.5, 3, '#211b16') + c(37.6, 14, 1.2, '#f6b08a') + l('M27 12c4-3.400 9-4.400 14-3.600', '#fffdf7', 1.6, 'opacity=".7"') + l('M29 40l6 3M29 34l8 2', DEEP, 1.5),
  shade + p('M14 13c5-6 31-6 36 0 3 14-1 34-18 44C15 47 11 27 14 13Z', '#5aa584', 'stroke="#211b16" stroke-width="2"') + p('M16 14c5-4 27-4 32 0l-1 6c-8-3-22-3-30 0Z', GOLD, LINE) + [21, 26.5, 32, 37.5, 43].map((x) => c(x, 14.6, 1.7, '#d94a2b')).join('')
    + p('M19 26c4-3 8-2 10 1-2 4-7 4-10-1ZM45 26c-4-3-8-2-10 1 2 4 7 4 10-1Z', '#211b16') + c(25, 26.6, 1.4, LIGHT) + c(39, 26.6, 1.4, LIGHT) + p('M32 25l4 13h-8Z', '#93cdb0', 'stroke="#211b16" stroke-width="1"') + p('M24 42c5-2 11-2 16 0-2 5-14 5-16 0Z', '#211b16') + l('M28 42v2.400M32 41.600v3.200M36 42v2.400', '#fffdf7', 1.4) + l('M18 33l5 3M46 33l-5 3M19 38l4 1.600M45 38l-4 1.600', '#211b16', 1.4) + p('M17 22c4-2.600 8-3 12-3-5 2-8 4-10.600 9Z', '#fffdf7', 'opacity=".25"') + c(11.5, 30, 3.2, GOLD) + c(52.500, 30, 3.2, GOLD),
  shade + p('M20 57V38c0-5 3-8 8-8h2V15l-3-7 6 3 4-1 2-5 3 7c4 1 7 4 9 7 1 3-1 5-4 5l-7 1v9c4 3 5 7 5 11v12h-6V46H27v11Z', GOLD, LINE) + p('M22 36c5-3 16-3 21 1l1 8c-6-2-16-2-22 0Z', '#d94a2b', 'stroke="#211b16" stroke-width="1.2"') + l('M22.500 40.600c6-2 15-2 21 .6', '#f6d365', 1.8, 'stroke-dasharray="2.600 2.600"') + c(41, 15.6, 1.5, '#211b16') + l('M46 21.600l3-.8', '#211b16', 1.3) + l('M32 13v14', LIGHT, 2) + l('M20 36c-3-1-4-3-3.600-6', DEEP, 3) + l('M23.500 48v7M38.500 48v7', LIGHT, 1.4, 'opacity=".8"'),
  shade + p('M14 13h36c0 15-6 24-15 26v8c6 1 10 4 10 9H19c0-5 4-8 10-9v-8c-9-2-15-11-15-26Z', GOLD, LINE) + e(32, 13, 18, 4.2, '#8f5c0d', LINE) + e(32, 13.6, 13, 2.4, '#4c86b8') + `<path d="M37 19.600a8 8 0 1 0 2.600 12 7 7 0 0 1-2.600-12Z" fill="#fffdf7" stroke="#211b16" stroke-width="1.2"/>` + l('M14.600 17c-7-1-9 11 4 14M49.400 17c7-1 9 11-4 14', '#211b16', 5) + l('M14.600 17c-7-1-9 11 4 14M49.400 17c7-1 9 11-4 14', GOLD, 2.200) + l('M18.500 19c1 6 3 10 6 13', '#fffdf7', 1.8, 'opacity=".65"') + l('M22 52.600h20', LIGHT, 1.6) + c(32, 43, 2, '#d94a2b'),
]

/** 营地：帐篷和篝火，viewBox 80×56 */
export const CAMP_ART = e(40, 50, 36, 5, '#211b16', 'opacity=".22"') + p('M8 49 34 10l26 39Z', '#f3e2bd', 'stroke="#211b16" stroke-width="1.9" stroke-linejoin="round"') + p('M34 10 21 49H8Z', '#d8ab70', 'stroke="#211b16" stroke-width="1.6" stroke-linejoin="round"') + p('M34 10l9 39H26Z', '#4a3222') + p('M34 10l9 39h6Z', '#fffdf7', 'stroke="#211b16" stroke-width="1.3" stroke-linejoin="round"') + l('M34 10V5M34 5l7 2-7 2', '#d94a2b', 1.6)
  + l('M61 49l12-4M61 45l12 4', '#211b16', 4.600) + l('M61 49l12-4M61 45l12 4', '#8c6239', 2.200) + p('M67 27c1 5 7 7 6.600 13-.3 4-3 6-6.600 6s-6.600-2-6.600-6c0-4 3-5 3.600-8 1.400 1 1.600 2 1.800 3 1-2 1.400-5 1.200-8Z', '#ef8f52', 'stroke="#211b16" stroke-width="1.6" stroke-linejoin="round"') + p('M67 35c.6 3 3 4 3 7 0 2-1.400 3.600-3 3.600s-3-1.400-3-3.400c0-3 2.600-4 3-7.200Z', '#f6d365')
/** 火把，viewBox 24×48 */
export const TORCH_ART = p('M9.500 24h5l-1.300 22h-2.400Z', '#8c6239', 'stroke="#211b16" stroke-width="1.4" stroke-linejoin="round"') + p('M7.500 21h9v5h-9Z', '#c98f4c', 'stroke="#211b16" stroke-width="1.4" stroke-linejoin="round"')
export const FLAME_ART = p('M12 1c1 6 8 8.600 8 15 0 4.600-3.600 7.600-8 7.600S4 20.600 4 16c0-4 2.600-5.400 3.400-9 1.600 1.200 2 2.400 2.200 4C11.200 8.400 12.200 5 12 1Z', '#ef8f52', 'stroke="#211b16" stroke-width="1.4" stroke-linejoin="round"') + p('M12 9.600c.6 3 4 4.600 4 7.800 0 2.800-1.800 4.600-4 4.600s-4-1.600-4-4.200c0-2.600 1.800-3.400 2.400-5.200.6.600.8 1.200 1 2 .6-1.400.8-3 .6-5Z', '#f6d365')
