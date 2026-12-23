/**
 * 地契横幅的矢量兜底图：每座城市一处地标，viewBox 240×110。
 * 只产出形状，颜色由 DeedArt.vue 按色组和明暗主题上色。内容是本文件里的常量，可以安全地用 v-html 插入。
 */
import { BOARD, GROUPS, isLot, STATION, UTILITY } from './data'

const BASE = 94
type Layer = 'far' | 'mid' | 'near' | 'lite' | 'snow'
const n = (v: number) => Math.round(v * 10) / 10
const path = (layer: Layer, d: string) => `<path class="${layer}" d="${d}"/>`
const rect = (layer: Layer, x: number, y: number, w: number, h: number, r = 0) => `<rect class="${layer}" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${r}"/>`
const dot = (layer: Layer, x: number, y: number, r: number) => `<circle class="${layer}" cx="${n(x)}" cy="${n(y)}" r="${r}"/>`
const line = (layer: Layer, d: string, w = 2) => `<path class="${layer} stroke" stroke-width="${w}" d="${d}"/>`

/** 飞檐屋顶，中心 x、檐口 y、宽 w、高 h */
const roof = (layer: Layer, x: number, y: number, w: number, h: number) => path(layer, `M${n(x - w / 2 - 5)} ${n(y)}q6 -1 9 -${h}h${n(w - 8)}q3 ${h - 1} 9 ${h}z`)
function pagoda(x: number, tiers: number, w: number, h: number, layer: Layer = 'near') {
  const step = h / tiers
  let out = ''
  for (let i = 0; i < tiers; i++) {
    const width = w * (1 - i * 0.1), y = BASE - i * step
    out += rect(layer, x - width / 2 + 2, y - step, width - 4, step) + roof(layer, x, y - step + 3, width, 5) + rect('lite', x - 1.5, y - step + 6, 3, Math.max(2, step - 9), 1)
  }
  return out + path(layer, `M${x - 1.5} ${n(BASE - h - 2)}h3l-1.5 -12z`)
}
function hall(x: number, w: number, h: number, floors = 1, layer: Layer = 'near') {
  let out = rect(layer, x - w / 2 - 6, BASE - 4, w + 12, 4)
  for (let i = 0; i < floors; i++) {
    const width = w * (1 - i * 0.24), top = BASE - 4 - (i + 1) * h
    out += rect(layer, x - width / 2, top, width, h) + roof(layer, x, top + 3, width + 6, 9)
    for (let k = 0, count = Math.max(2, Math.floor(width / 13)); k < count; k++) out += rect('lite', x - width / 2 + (width / count) * (k + 0.5) - 2, top + 6, 4, h - 8, 1)
  }
  return out
}
function block(x: number, w: number, h: number, layer: Layer = 'mid') {
  let out = rect(layer, x, BASE - h, w, h, 1.5)
  if (layer !== 'far') for (let y = BASE - h + 6; y < BASE - 8; y += 9) for (let k = x + 4; k < x + w - 4; k += 7) out += rect('lite', k, y, 3, 4, 0.5)
  return out
}
const peak = (layer: Layer, x: number, w: number, h: number) => path(layer, `M${n(x - w / 2)} ${BASE}C${n(x - w * 0.36)} ${n(BASE - h * 1.2)} ${n(x + w * 0.28)} ${n(BASE - h * 1.28)} ${n(x + w / 2)} ${BASE}z`)
const mount = (layer: Layer, x: number, w: number, h: number) => path(layer, `M${n(x - w / 2)} ${BASE}L${n(x)} ${n(BASE - h)}L${n(x + w / 2)} ${BASE}z`)
const snow = (x: number, w: number, h: number) => path('snow', `M${n(x)} ${n(BASE - h)}l${n(w * 0.16)} ${n(h * 0.32)}l-${n(w * 0.08)} -4l-${n(w * 0.08)} 6l-${n(w * 0.07)} -7l-${n(w * 0.09)} 5z`)
const water = () => line('lite', 'M8 101q8 -4 16 0t16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0', 1.6)
const skyline = () => block(8, 22, 34, 'far') + block(34, 16, 50, 'far') + block(188, 20, 44, 'far') + block(212, 22, 30, 'far')
const boat = (x: number, y = 97) => path('near', `M${x} ${y}h26l-5 6h-16z`) + path('lite', `M${x + 12} ${y - 2}v-18l11 18z`)
const tree = (x: number, s = 1) => rect('near', x - 1, BASE - 10 * s, 2, 10 * s) + dot('mid', x, BASE - 14 * s, 8 * s)

/** 按色组内的顺序，与棋盘上的先后一致 */
const CITY: Record<string, string> = {
  敦煌: path('far', 'M0 94V66q40 -26 86 -4t92 -10 62 8v34z') + path('mid', 'M0 94V80q46 -22 96 -2t144 -8v24z') + hall(152, 46, 14, 3) + path('near', 'M34 88q2 -14 8 -14t6 6q4 -6 8 0 6 -4 8 2v-12l5 -4 5 3 -5 3 -1 16h-3l-1 8h-2l-1 -8h-14l-1 8h-2z'),
  大同: path('far', 'M0 94V58h60l14 -12h70l20 14h76v34z') + [18, 62, 196].map((x) => `<path class="mid" d="M${x} 94V76a13 13 0 0 1 26 0v18z"/><circle class="lite" cx="${x + 13}" cy="78" r="4"/><path class="lite" d="M${x + 5} 94q8 -14 16 0z"/>`).join('') + pagoda(126, 5, 40, 62),
  桂林: peak('far', 40, 70, 48) + peak('far', 206, 80, 54) + peak('mid', 84, 62, 66) + peak('mid', 168, 58, 58) + peak('near', 126, 40, 44) + water() + boat(40) + boat(150, 98),
  丽江: mount('far', 70, 150, 70) + snow(70, 150, 70) + mount('mid', 168, 140, 56) + snow(168, 140, 56) + [30, 74, 118, 162, 206].map((x, i) => rect('near', x - 16, BASE - 16 - (i % 2) * 5, 32, 16 + (i % 2) * 5) + roof('near', x, BASE - 14 - (i % 2) * 5, 34, 8) + rect('lite', x - 3, BASE - 10, 6, 6, 1)).join(''),
  大理: mount('far', 50, 130, 48) + mount('far', 170, 160, 58) + pagoda(120, 8, 26, 72) + pagoda(78, 6, 17, 46, 'mid') + pagoda(162, 6, 17, 46, 'mid') + water(),
  洛阳: path('mid', 'M0 94V46q30 -14 70 -8t100 -6 70 10v52z') + [70, 120, 170].map((x, i) => `<path class="far" d="M${x - 19} 94V62a19 19 0 0 1 38 0v32z"/>` + dot('lite', x, 66, i === 1 ? 7 : 5.4) + path('lite', `M${x - 13} 94q2 -20 13 -20t13 20z`)).join(''),
  开封: skyline() + pagoda(74, 9, 24, 74, 'mid') + hall(156, 66, 17, 2),
  西安: skyline() + path('mid', 'M0 94V78h8v-5h8v5h8v-5h8v5h8v-5h8v5h144v-5h8v5h8v-5h8v5h8v-5h8v5h8v16z') + hall(120, 60, 18, 2) + pagoda(200, 5, 26, 58),
  长沙: peak('far', 60, 150, 44) + skyline() + hall(82, 44, 16, 2) + path('mid', 'M150 94v-30q0 -18 16 -20 -2 -12 8 -13t10 12q14 4 16 22v29z') + water(),
  武汉: skyline() + hall(66, 48, 13, 4) + line('near', 'M118 94V50M204 94V50M100 82H238M118 52Q161 92 204 52M118 52Q104 66 100 80M204 52Q222 72 238 80', 3) + water(),
  重庆: mount('far', 40, 120, 52) + block(20, 20, 58) + block(44, 16, 74) + block(64, 22, 50) + [[108, 40], [130, 52], [152, 62], [174, 46]].map(([x, h]) => rect('near', x!, BASE - h!, 24, h!) + roof('near', x! + 12, BASE - h! + 3, 26, 7) + rect('lite', x! + 5, BASE - h! + 9, 5, 5, 1) + rect('lite', x! + 14, BASE - h! + 9, 5, 5, 1)).join('') + line('lite', 'M6 22L234 40', 1.4) + rect('near', 112, 32, 18, 11, 3),
  青岛: skyline() + line('near', 'M70 96H196', 5) + rect('near', 184, 70, 26, 24) + roof('near', 197, 73, 28, 8) + roof('near', 197, 63, 16, 7) + path('mid', 'M22 94V66l14 -14 14 14v28z') + path('near', 'M30 66v-26l6 -10 6 10v26z') + water() + boat(98, 99),
  大连: skyline() + path('mid', 'M66 94V60h12V48h10V36l8 -12 8 12v12h10v12h12v34z') + rect('lite', 90, 62, 12, 32, 6) + line('near', 'M140 94V44M222 94V44M130 82H240M140 46Q181 88 222 46', 3) + water(),
  天津: skyline() + '<circle class="near stroke" stroke-width="3.4" cx="120" cy="52" r="36"/>' + line('mid', 'M120 16V88M84 52H156M94.500 26.500 145.500 77.500M145.500 26.500 94.500 77.500', 1.4) + Array.from({ length: 8 }, (_, i) => dot('lite', 120 + 36 * Math.cos((i * Math.PI) / 4), 52 + 36 * Math.sin((i * Math.PI) / 4), 3.6)).join('') + line('near', 'M60 94Q120 74 180 94', 5) + water(),
  厦门: peak('far', 190, 130, 48) + path('mid', 'M30 94V60h26V46h30V60h26v34z') + path('near', 'M44 46a27 24 0 0 1 54 0z') + [40, 60, 80, 98].map((x) => rect('lite', x - 3, 68, 6, 14, 3)).join('') + line('near', 'M168 94q2 -26 -4 -44', 3.4) + path('mid', 'M164 50q-22 -12 -30 4 16 -6 30 -4 -14 -18 -4 -24 8 8 4 24 10 -20 24 -14 -4 10 -24 14 24 -4 28 12 -14 -4 -28 -12z') + water(),
  南京: skyline() + path('mid', 'M0 94V74h240v20z') + [58, 120, 182].map((x) => `<path class="far" d="M${x - 11} 94V84a11 11 0 0 1 22 0v10z"/>`).join('') + hall(120, 84, 16, 2) + tree(24) + tree(216),
  苏州: path('far', 'M0 94V64h54V50h46v14h140v30z') + path('near', 'M60 94q50 -50 104 0h-18q-34 -30 -68 0z') + [18, 200].map((x) => rect('mid', x - 14, 66, 36, 28) + roof('near', x + 4, 69, 40, 9) + rect('lite', x, 74, 8, 9, 4)).join('') + water() + boat(98, 99),
  杭州: peak('far', 60, 150, 36) + peak('far', 180, 140, 44) + pagoda(178, 5, 34, 62, 'mid') + line('near', 'M20 94Q62 66 104 94', 5) + [74, 98, 122].map((x) => path('near', `M${x + 30} 104h10l-2 -7h-6z`) + dot('lite', x + 35, 95, 2.4)).join('') + water(),
  成都: peak('far', 50, 160, 40) + hall(74, 56, 15, 2, 'mid') + `<g transform="translate(166 60)">${dot('snow', 0, 0, 25)}${dot('near', -19, -19, 8)}${dot('near', 19, -19, 8)}<ellipse class="near" cx="-9" cy="-1" rx="6" ry="8" transform="rotate(24 -9 -1)"/><ellipse class="near" cx="9" cy="-1" rx="6" ry="8" transform="rotate(-24 9 -1)"/><ellipse class="near" cx="0" cy="9" rx="4" ry="2.800"/></g>` + line('mid', 'M214 94V30M226 94V42M214 52l12 -8M226 62l10 -8', 3),
  广州: skyline() + block(36, 20, 62) + block(60, 24, 44) + path('near', 'M112 94Q126 54 114 16h14Q116 54 130 94z') + line('near', 'M121 16V4', 2) + line('lite', 'M115 30h11M117 44h7M117 60h7M114 76h13', 1.4) + block(156, 26, 70) + block(186, 18, 52) + water(),
  上海: skyline() + block(150, 18, 76) + path('mid', 'M176 94V24q10 -8 16 4v66z') + block(196, 20, 60) + line('near', 'M76 94L88 60M104 94L92 60M90 92V8', 3) + dot('near', 90, 58, 12) + dot('near', 90, 30, 7) + dot('near', 90, 16, 3.4) + dot('lite', 86, 54, 3) + water(),
  北京: skyline() + path('mid', 'M0 94V80h240v14z') + `<g>${roof('near', 120, 38, 52, 12)}${roof('near', 120, 54, 68, 11)}${roof('near', 120, 70, 84, 11)}${rect('near', 90, 66, 60, 18)}${rect('near', 98, 50, 44, 10)}${rect('near', 104, 36, 32, 8)}${path('lite', 'M117 27l3 -10 3 10z')}</g>` + [96, 108, 120, 132, 144].map((x) => rect('lite', x - 2, 72, 4, 12, 1)).join('') + path('snow', 'M60 94l6 -10h108l6 10z'),
}
const STATIONS = [
  skyline() + path('mid', 'M30 94V62h180v32z') + path('near', 'M22 64Q120 14 218 64z') + dot('snow', 120, 50, 9) + line('near', 'M120 50V44M120 50l4 3', 1.6),
  peak('far', 60, 150, 44) + path('mid', 'M40 94V56h44V40h72v16h44v38z') + roof('near', 120, 44, 80, 12) + [54, 68, 172, 186].map((x) => rect('lite', x - 3, 66, 6, 14, 3)).join(''),
  skyline() + path('near', 'M34 94V70q86 -44 172 0v24z') + [62, 91, 120, 149, 178].map((x) => rect('lite', x - 6, 74, 12, 14, 2)).join(''),
  mount('far', 70, 150, 50) + rect('mid', 44, 54, 152, 40, 3) + roof('near', 120, 58, 160, 10) + rect('near', 112, 28, 16, 30) + roof('near', 120, 30, 20, 7) + dot('snow', 120, 40, 5),
].map((back) => back + `<g>${path('near', 'M44 104V88q0 -6 6 -6h104q22 0 30 22z')}${[56, 78, 100, 122].map((x) => rect('snow', x, 86, 16, 8, 2)).join('')}${path('snow', 'M146 86h8q10 1 15 8h-23z')}</g>` + line('lite', 'M10 105H230', 2))
const UTILITIES = [
  skyline() + [70, 170].map((x) => line('near', `M${x - 20} 94L${x} 20L${x + 20} 94M${x - 22} 40H${x + 22}M${x - 16} 28H${x + 16}M${x - 12} 66L${x + 15} 78M${x + 12} 66L${x - 15} 78M${x - 9} 52H${x + 9}`, 2.4)).join('') + line('mid', 'M0 46Q30 60 48 40M92 40Q120 62 148 40M192 40Q216 60 240 46', 1.4) + path('lite', 'M124 24l-14 24h10l-5 20 17 -27h-11z'),
  peak('far', 60, 150, 40) + path('mid', 'M26 94V60h188v34z') + [54, 96, 144, 186].map((x) => `<path class="near" d="M${x - 11} 94V80a11 11 0 0 1 22 0v14z"/>`).join('') + rect('near', 20, 56, 200, 6) + path('lite', 'M120 14q15 20 15 28a15 15 0 0 1 -30 0q0 -8 15 -28z') + water(),
]
/** 格子编号 → 图形 */
export const DEED_ART: Record<number, string> = Object.fromEntries(GROUPS.flatMap((lots, group) => lots.map((at, i) => {
  const space = BOARD[at]
  return [at, group === STATION ? STATIONS[i]! : group === UTILITY ? UTILITIES[i]! : isLot(space) ? CITY[space.name] ?? '' : '']
})))
/** 格子编号 → 可替换素材的路径 */
export const DEED_ASSET: Record<number, string> = Object.fromEntries(GROUPS.flatMap((lots, group) => lots.map((at, i) => [at,
  group === STATION ? `monopoly/stations/st-${i}` : group === UTILITY ? `monopoly/utilities/${i ? 'util-water' : 'util-power'}` : `monopoly/deeds/g${group}-${i}`])))
