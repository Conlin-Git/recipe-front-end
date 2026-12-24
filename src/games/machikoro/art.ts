/**
 * 建筑与地标的小插画：viewBox 48×36 的 SVG 片段，全部由几何图形拼成。内容是本文件里的常量，可以安全地用 v-html 插入。
 * 墨线写在最外层的 <g> 上由大块面继承；窗格、纽扣一类的小零件描了边会糊成一团，尺寸小于阈值就不描。
 */
import type { CardId, MarkId } from './cards'

const INK = '#211b16'
const bare = (small: boolean) => (small ? ' stroke="none"' : '')
const r = (x: number, y: number, w: number, h: number, fill: string, rx = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"${bare(Math.min(w, h) < 3.2)}/>`
const c = (x: number, y: number, radius: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}"${bare(radius < 2.2)}/>`
const p = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`
const l = (d: string, stroke: string, w = 1.6) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
const ground = (fill = '#b7d09a') => `<ellipse cx="24" cy="32" rx="22" ry="3.6" fill="${fill}" stroke="none"/>`
const GLASS = '#cfe4ea', WOOD = '#8c6239', CREAM = '#fffdf7'
/** 带条纹雨棚的小店 */
const shop = (wall: string, a: string, b = CREAM) => ground('#d8cdb8') + r(9, 12, 30, 20, wall, 1.5) + r(13, 21, 9, 11, WOOD, 1) + r(25, 21, 11, 7, GLASS, 1)
  + [0, 1, 2, 3, 4, 5].map((i) => p(`M${7.5 + i * 5.5} 12h5.5v5a2.75 2.75 0 0 1-5.5 0Z`, i % 2 ? b : a)).join('')
/** 带锯齿屋顶和烟囱的工厂 */
const factory = (wall: string, roof: string) => ground('#cfc8bb') + r(37, 6, 5, 26, '#c97f5a') + r(6, 17, 34, 15, wall) + p('M6 17l8-7v7l8-7v7l8-7v7h10v2H6Z', roof) + `<g stroke-width=".8">${c(40, 3.6, 2.4, CREAM)}</g>` + c(44, 2.6, 1.8, '#efe6d6')
const tree = (x: number, y: number, s: number, fill: string) => r(x - 1.2, y, 2.4, 7, WOOD) + p(`M${x} ${y - s * 2}l${s} ${s * 1.3}h-${s * 0.5}l${s * 0.7} ${s}h-${s * 2.4}l${s * 0.7}-${s}h-${s * 0.5}Z`, fill)
const flower = (x: number, y: number, fill: string) => l(`M${x} ${y}v9`, '#2d7353', 1.4) + [[0, -3], [2.9, -0.9], [1.8, 2.4], [-1.8, 2.4], [-2.9, -0.9]].map(([a, b]) => `<circle cx="${x + a!}" cy="${y + b!}" r="2.6" fill="${INK}" stroke="none"/>`).join('') + [[0, -3], [2.9, -0.9], [1.8, 2.4], [-1.8, 2.4], [-2.9, -0.9]].map(([a, b]) => c(x + a!, y + b!, 2, fill)).join('') + c(x, y, 1.6, '#f6d365')
const stalk = (x: number) => l(`M${x} 31V13`, '#a8741a', 1.3) + '<g stroke-width=".6">' + [0, 1, 2, 3].map((i) => `<ellipse cx="${x - 2}" cy="${13 + i * 3.4}" rx="1.5" ry="2.4" fill="#edb93c" transform="rotate(-28 ${x - 2} ${13 + i * 3.4})"/><ellipse cx="${x + 2}" cy="${13 + i * 3.4}" rx="1.5" ry="2.4" fill="#d99e22" transform="rotate(28 ${x + 2} ${13 + i * 3.4})"/>`).join('') + `<ellipse cx="${x}" cy="10" rx="1.5" ry="2.6" fill="#edb93c"/></g>`
const windows = (x: number, y: number, cols: number, rows: number, fill = GLASS) => Array.from({ length: cols * rows }, (_, i) => r(x + (i % cols) * 4, y + Math.floor(i / cols) * 4.6, 2.6, 3, fill)).join('')
const boat = (hull: string, sail: string) => `<path d="M0 31q4-3 8 0t8 0 8 0 8 0 8 0 8 0v5H0Z" fill="#7fb3cf" stroke="none"/>` + p('M7 22h34l-5 9H12Z', hull) + r(7, 21, 34, 3.2, CREAM) + sail

/** 给一组插画统一套上墨线 */
const inked = <T extends string>(arts: Record<T, string>) => Object.fromEntries(Object.entries<string>(arts).map(([id, art]) => [id, `<g stroke="${INK}" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round">${art}</g>`])) as Record<T, string>

export const CARD_ART = inked<CardId>({
  wheat: ground('#e3c574') + [9, 16.5, 24, 31.5, 39].map(stalk).join(''),
  ranch: ground() + l('M4 24h40M8 20v11M40 20v11', '#a9763f', 2) + `<ellipse cx="24" cy="20" rx="11" ry="7" fill="#fffdf7"/>` + p('M18 15q5-3 8 1-1 5-6 5-4-2-2-6ZM30 20q4-1 4 3-2 3-5 1Z', '#4a4038') + r(16, 25, 2.6, 6, CREAM) + r(29, 25, 2.6, 6, CREAM) + `<ellipse cx="11.5" cy="16" rx="4.4" ry="5" fill="#fffdf7"/><ellipse cx="11" cy="19" rx="3.4" ry="2.4" fill="#f3b8b0"/>` + c(10, 14.5, 0.9, INK) + c(13.4, 14.5, 0.9, INK),
  bakery: shop('#f6e2bd', '#dc9438') + `<ellipse cx="24" cy="7" rx="9" ry="4.4" fill="#d59443"/>` + l('M19 6l2 3M23.4 5.4l2 3M28 5.6l1.6 2.8', '#fbe3b8', 1.4),
  cafe: shop('#f0dcc6', '#d94a2b') + l('M29 4.4a2.6 2.6 0 0 1 0 5', INK, 1.4) + p('M17 3h12v4a6 6 0 0 1-12 0Z', CREAM) + r(18.4, 4, 9.2, 2, '#7a4a2a', 1),
  store: ground('#d8cdb8') + r(6, 11, 36, 21, '#fff8ea', 1.5) + r(6, 11, 36, 3.4, '#3f8a63') + r(6.6, 14.6, 34.8, 2, '#dc7a35') + r(10, 19, 12, 13, GLASS, 1) + l('M16 19v13', INK, .9) + r(26, 19, 13, 8, GLASS, 1) + r(15, 4, 18, 7, '#3f8a63', 1.5) + `<text x="24" y="9.8" font-size="6" font-weight="800" text-anchor="middle" fill="#fffdf7" stroke="none">24H</text>`,
  forest: ground() + tree(12, 25, 6, '#6aa86f') + tree(36, 25, 6, '#6aa86f') + tree(24, 25, 8.4, '#2d7353'),
  stadium: ground('#cfc8bb') + `<ellipse cx="24" cy="19" rx="21" ry="12" fill="#c9b99e"/><ellipse cx="24" cy="17" rx="21" ry="11" fill="#f6ecd9"/><ellipse cx="24" cy="17.6" rx="14" ry="6.6" fill="#6aa86f"/><path d="M24 11v13M14 17.6h20" stroke="#fffdf7" stroke-width="1"/><ellipse cx="24" cy="17.6" rx="3" ry="1.7" fill="none" stroke="#fffdf7" stroke-width="1"/>` + l('M6 10V3M42 10V3', INK, 1.4) + r(3, 0.8, 6, 3.4, '#f6d365') + r(39, 0.8, 6, 3.4, '#f6d365'),
  tv: ground('#cfc8bb') + r(9, 14, 22, 18, '#b48fa8', 1) + windows(12, 17, 4, 3) + l('M36 32l4-28 4 28M37.4 22h5.2M38.4 14h3.2', '#c4431f', 1.7) + c(40, 4, 1.8, '#d94a2b') + l('M35.5 5a6 6 0 0 1 0-4M44.5 5a6 6 0 0 0 0-4', '#c4431f', 1.2) + r(14, 8, 12, 6, '#6e4562', 1) + `<path d="M18.4 9.2v3.6l3.6-1.8Z" fill="#fffdf7" stroke="none"/>`,
  business: ground('#cfc8bb') + r(8, 9, 12, 23, '#8fb8d6', 1) + windows(10, 12, 2, 4) + r(22, 3, 13, 29, '#3f78a8', 1) + windows(24.4, 6, 2, 5) + r(36, 15, 8, 17, '#e9cf9c', 1) + windows(38, 18, 1, 3),
  cheese: factory('#f6e6c0', '#e0a636') + p('M12 28.4l12-7.4 4 7.4Z', '#f9d765') + r(12, 28.2, 16, 3.4, '#efbd48') + c(21, 26.6, 1.2, '#c4821a') + c(17.6, 30, 0.9, '#c4821a'),
  furniture: factory('#ecd2b0', '#a9683f') + l('M16 19v11M16 25h9v5M25 25v5', '#5c3a24', 2.2),
  mine: ground('#cbbda4') + p('M3 32 17 7l7 9 6-7 15 23Z', '#a3968a') + `<path d="M17 7.6l6.4 8.4-3.4 2-4-4-4 3Z" fill="#efe6d6" stroke="none"/>` + p('M16 32v-7a7 7 0 0 1 14 0v7Z', '#3a322b') + l('M16 32v-7a7 7 0 0 1 14 0v7', '#c98f4c', 2) + r(18.6, 26.6, 9.4, 4.4, '#e6ae47', 1) + c(21, 32, 1.5, INK) + c(26, 32, 1.5, INK),
  family: shop('#f8e8d2', '#d94a2b', '#f9e0a0') + c(24, 6, 5.4, CREAM) + l('M21.8 3v2.4M23.2 3v2.4M22.5 5.4V9M26 3v6M26 3q1.6 1 0 3.4', '#a63218', 0.9),
  orchard: ground() + r(22, 20, 4, 12, WOOD) + c(16, 16, 8, '#5b9c68') + c(32, 16, 8, '#5b9c68') + c(24, 11, 9.6, '#7ab57c') + [[15, 15], [22, 9], [30, 11], [34, 18], [24, 17]].map(([x, y]) => c(x!, y!, 2.3, '#d94a2b')).join(''),
  market: ground('#d8cdb8') + l('M9 12v20M39 12v20', WOOD, 2) + [0, 1, 2, 3, 4, 5].map((i) => p(`M${7.5 + i * 5.5} 6h5.5v6a2.75 2.75 0 0 1-5.5 0Z`, i % 2 ? CREAM : '#3f8a63')).join('') + [12, 17, 22].map((x) => c(x, 21.4, 2.8, '#dc6a35')).join('') + [28, 32.6, 37].map((x) => c(x, 21.4, 2.6, '#8fbf6a')).join('') + r(7, 23, 34, 8, '#c98f4c', 1),
  sushi: ground('#d8cdb8') + r(6, 24, 36, 4, '#c98f4c', 1.5) + r(10, 28, 3.4, 4, '#8c6239') + r(34.6, 28, 3.4, 4, '#8c6239') + `<ellipse cx="24" cy="20" rx="14" ry="5.6" fill="#fffdf7"/>` + p('M9 17q15-12 30 0-3 5-15 4.4T9 17Z', '#ea7a4f') + l('M17 11.6l-2.4 6M24 10.2l-1.6 7.6M31 11.8l-1 6.4', '#ffe0cd', 1.5),
  garden: ground() + flower(10, 19, '#d94a2b') + flower(19, 15, '#f2a0b5') + flower(28.6, 20, '#a77f9c') + flower(38, 16, '#e6ae47'),
  florist: shop('#fbe9e4', '#e66487') + flower(19, 5.8, '#d94a2b') + flower(29, 5.8, '#a77f9c'),
  pizza: ground('#d8cdb8') + p('M6 11q18-9 36 0L24 34Z', '#f4cd62') + p('M5 11q19-10.4 38 0l-2 3.4q-17-8.4-34 0Z', '#c98f4c') + c(17.6, 17.4, 2.6, '#d94a2b') + c(29, 16.4, 2.6, '#d94a2b') + c(24, 24.4, 2.5, '#d94a2b') + c(23.4, 17.6, 1, '#2d7353'),
  publisher: ground('#cfc8bb') + r(7, 10, 34, 22, '#8a5a7c', 1.5) + p('M12 15q6-2 12 1 6-3 12-1v12q-6-2-12 1-6-3-12-1Z', CREAM) + l('M24 16v12M15 18.4l6 .8M15 21.6l6 .8M27 19.2l6-.8M27 22.4l6-.8', '#a3917f', 1) + r(19, 4, 10, 6, '#6e4562', 1),
  mackerel: boat('#d94a2b', l('M22 21V7', INK, 2) + p('M23.4 7.4 35 19H23.4Z', CREAM)) + `<g stroke-width=".8">${p('M12 15q5-5 9 0-4 5-9 0Zm-3-2.6L12 15l-3 2.6Z', '#6ea5d8')}</g>`,
  burger: ground('#d8cdb8') + r(10, 20.2, 28, 4.8, '#7a4a2c', 2) + r(10, 17.6, 28, 3.2, '#f4cd62') + r(9, 14.8, 30, 3.3, '#7ab56a', 1.5) + p('M10 15a14 10 0 0 1 28 0Z', '#e2a24c') + p('M10 25h28v2a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4Z', '#e2a24c') + [[18, 10], [24, 8.4], [30, 10.4]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="1.3" ry=".8" fill="#fff6df" stroke="none"/>`).join(''),
  tax: ground('#cfc8bb') + p('M5 13 24 3l19 10Z', '#a77f9c') + r(6, 13, 36, 3.3, '#f3e8dc') + [9, 17, 25, 33].map((x) => r(x, 16, 5, 13, '#fffaf0', 0.6)).join('') + r(5, 29, 38, 3.3, '#e4d5c6') + c(24, 9.2, 2.4, '#f0c455'),
  warehouse: ground('#cfc8bb') + p('M4 15 24 5l20 10v17H4Z', '#d9a05c') + p('M2.6 15.4 24 4.4l21.4 11-1.2 2.2L24 7.4 3.8 17.6Z', '#8c6239') + r(12, 19, 24, 13, '#6b4e38') + r(14, 24, 8, 8, '#efc98a') + r(24, 24, 9, 8, '#e0b06a') + l('M18 24v8M28.4 24v8', '#8c6239', 1),
  tuna: boat('#2d6699', r(25, 12, 10, 9, CREAM, 1) + r(27, 14, 6, 3, GLASS) + l('M20 21V6l-12 9', INK, 1.5) + r(29, 7, 4, 5, '#d94a2b')) + `<g stroke-width=".8">${p('M4 13q6-6 12 0-6 6-12 0Zm14-3.4L15.4 13l2.6 3.4Z', '#6ea5d8')}</g>`,
})

export const MARK_ART = inked<MarkId | 'cityhall'>({
  station: ground('#cfc8bb') + p('M6 14 24 4l18 10Z', '#c9502f') + r(8, 14, 32, 10, '#f6e6cb') + c(24, 13, 3.4, CREAM) + l('M24 11.4V13l1.2.8', INK, 1) + r(10, 20, 28, 10, '#3f78a8', 3) + r(13, 22.4, 6, 4, GLASS, 1) + r(21, 22.4, 6, 4, GLASS, 1) + r(29, 22.4, 6, 4, GLASS, 1) + l('M6 32h36', INK, 1.6),
  mall: ground('#cfc8bb') + r(5, 13, 38, 19, '#f4d48a', 1.5) + r(5, 13, 38, 4, '#dc7a35') + windows(9, 20, 3, 2) + windows(29, 20, 3, 2) + r(20, 20, 8, 12, GLASS) + p('M17 5h14l1.6 9H15.4Z', '#d94a2b') + l('M20.6 8V6a3.4 3.4 0 0 1 6.8 0v2', CREAM, 1.3),
  park: ground() + l('M24 16 15 32M24 16l9 16', INK, 1.8) + `<circle cx="24" cy="15" r="11.6" fill="#fffdf7" stroke="#8a5a7c" stroke-width="1.8"/>` + l('M24 3.4v23.2M12.4 15h23.2M15.8 6.8l16.4 16.4M32.2 6.8 15.8 23.2', '#c9a9bd', 1) + [[24, 3.4], [32.2, 6.8], [35.6, 15], [32.2, 23.2], [24, 26.6], [15.8, 23.2], [12.4, 15], [15.8, 6.8]].map(([x, y], i) => c(x!, y!, 2.4, ['#d94a2b', '#e6ae47', '#3f8a63', '#3f78a8'][i % 4]!)).join('') + c(24, 15, 2.2, '#8a5a7c'),
  radio: ground() + l('M24 4 15 32M24 4l9 28M21.4 12h5.2M19.4 18.6h9.2M17.2 25.4h13.6M21.4 12l7.2 6.6M26.6 12l-7.2 6.6M19.4 18.6l11.4 6.8M28.6 18.6l-11.4 6.8', '#d0452a', 1.6) + c(24, 3.6, 2.2, '#f0c455') + l('M18.6 7a7.4 7.4 0 0 1 0-6.4M29.4 7a7.4 7.4 0 0 0 0-6.4M15.4 8.6a11.4 11.4 0 0 1 0-9M32.6 8.6a11.4 11.4 0 0 0 0-9', '#c4821a', 1.3),
  harbor: `<path d="M0 30q4-3 8 0t8 0 8 0 8 0 8 0 8 0v6H0Z" fill="#7fb3cf" stroke="none"/>` + r(4, 24, 22, 6, '#cbbda4') + l('M12 24V6h22M12 11l8-5M12 6l-5 5v3', INK, 3.6) + l('M12 24V6h22M12 11l8-5M12 6l-5 5v3', '#dc9438', 1.8) + l('M30 6v8', INK, 1.1) + r(26, 14, 8, 5, '#d94a2b') + r(27, 23, 8, 5, '#3f78a8') + r(35.6, 23, 8, 5, '#3f8a63') + r(24, 28, 21, 3.2, '#8c6239', 1),
  airport: ground('#cfc8bb') + r(9, 13, 6, 19, '#f3e8d6') + p('M5 6h14l-2 7H7Z', '#3f78a8') + r(7.4, 7.6, 9.2, 3, GLASS) + r(15, 24, 28, 8, '#fffaf0', 1) + windows(18, 26, 6, 1) + p('M22 17l18-9q3-1 3.6.4T41 12L30 17l-2 5-2.4 1 .4-4-3 .6Z', CREAM),
  cityhall: ground('#cfc8bb') + r(7, 17, 34, 15, '#f8ecd4', 1) + r(22, 4, 4, 8, '#ecd9b6') + p('M16 17 24 10l8 7Z', '#3f78a8') + p('M21 5l3-4 3 4Z', '#3f78a8') + [10, 16, 29, 35].map((x) => r(x, 21, 3, 6, GLASS)).join('') + r(21.5, 22, 5, 10, WOOD, 1),
})
