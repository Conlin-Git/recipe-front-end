/** 建筑与地标的小插画：viewBox 48×36 的 SVG 片段，全部由几何图形拼成。内容是本文件里的常量，可以安全地用 v-html 插入。 */
import type { CardId, MarkId } from './cards'

const r = (x: number, y: number, w: number, h: number, fill: string, rx = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"/>`
const c = (x: number, y: number, radius: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}"/>`
const p = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`
const l = (d: string, stroke: string, w = 1.6) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
const ground = (fill = '#a9c987') => `<ellipse cx="24" cy="32" rx="22" ry="3.6" fill="${fill}"/>`
const GLASS = '#bfe0ee', WOOD = '#8a5a34'
/** 带条纹雨棚的小店 */
const shop = (wall: string, a: string, b = '#fff') => ground('#d8cdb8') + r(9, 12, 30, 20, wall, 1.5) + r(13, 21, 9, 11, WOOD, 1) + r(25, 21, 11, 7, GLASS, 1)
  + [0, 1, 2, 3, 4, 5].map((i) => p(`M${7.5 + i * 5.5} 12h5.5v5a2.75 2.75 0 0 1-5.5 0Z`, i % 2 ? b : a)).join('')
/** 带锯齿屋顶和烟囱的工厂 */
const factory = (wall: string, roof: string) => ground('#cfc8bb') + r(37, 6, 5, 26, '#a8604a') + r(6, 17, 34, 15, wall) + p('M6 17l8-7v7l8-7v7l8-7v7h10v2H6Z', roof) + c(40, 4, 2.4, '#e8e4dc') + c(44, 2.6, 1.8, '#e8e4dc')
const tree = (x: number, y: number, s: number, fill: string) => r(x - 1.2, y, 2.4, 7, WOOD) + p(`M${x} ${y - s * 2}l${s} ${s * 1.3}h-${s * 0.5}l${s * 0.7} ${s}h-${s * 2.4}l${s * 0.7}-${s}h-${s * 0.5}Z`, fill)
const flower = (x: number, y: number, fill: string) => l(`M${x} ${y}v9`, '#4b8a4a', 1.4) + [[0, -3], [2.9, -0.9], [1.8, 2.4], [-1.8, 2.4], [-2.9, -0.9]].map(([a, b]) => c(x + a!, y + b!, 2.1, fill)).join('') + c(x, y, 1.6, '#ffd45e')
const stalk = (x: number) => l(`M${x} 31V13`, '#b9862a', 1.3) + [0, 1, 2, 3].map((i) => `<ellipse cx="${x - 2}" cy="${13 + i * 3.4}" rx="1.5" ry="2.4" fill="#edb93c" transform="rotate(-28 ${x - 2} ${13 + i * 3.4})"/><ellipse cx="${x + 2}" cy="${13 + i * 3.4}" rx="1.5" ry="2.4" fill="#d99e22" transform="rotate(28 ${x + 2} ${13 + i * 3.4})"/>`).join('') + `<ellipse cx="${x}" cy="10" rx="1.5" ry="2.6" fill="#edb93c"/>`
const windows = (x: number, y: number, cols: number, rows: number, fill = GLASS) => Array.from({ length: cols * rows }, (_, i) => r(x + (i % cols) * 4, y + Math.floor(i / cols) * 4.6, 2.6, 3, fill)).join('')
const boat = (hull: string, sail: string) => `<path d="M0 31q4-3 8 0t8 0 8 0 8 0 8 0 8 0v5H0Z" fill="#6fb2d8"/>` + p('M7 22h34l-5 9H12Z', hull) + r(7, 21, 34, 2.4, '#fff') + sail

export const CARD_ART: Record<CardId, string> = {
  wheat: ground('#e3c574') + [9, 16.5, 24, 31.5, 39].map(stalk).join(''),
  ranch: ground() + l('M4 24h40M8 20v11M40 20v11', '#c9a877', 2) + `<ellipse cx="24" cy="20" rx="11" ry="7" fill="#fffdf8"/>` + p('M18 15q5-3 8 1-1 5-6 5-4-2-2-6ZM30 20q4-1 4 3-2 3-5 1Z', '#4a4440') + r(16, 25, 2.6, 6, '#fffdf8') + r(29, 25, 2.6, 6, '#fffdf8') + `<ellipse cx="11.5" cy="16" rx="4.4" ry="5" fill="#fffdf8"/><ellipse cx="11" cy="19" rx="3.4" ry="2.4" fill="#f0b3a4"/>` + c(10, 14.5, 0.9, '#2d2a27') + c(13.4, 14.5, 0.9, '#2d2a27'),
  bakery: shop('#f3dcb4', '#d98a3d') + `<ellipse cx="24" cy="7" rx="9" ry="4.4" fill="#d59443"/>` + l('M19 6l2 3M23.4 5.4l2 3M28 5.6l1.6 2.8', '#fbe3b8', 1.4),
  cafe: shop('#e9d3c0', '#b8453a') + p('M17 3h12v4a6 6 0 0 1-12 0Z', '#fff') + l('M29 4.4a2.6 2.6 0 0 1 0 5', '#fff', 1.6) + r(18.4, 4, 9.2, 2, '#7a4a2a', 1),
  store: ground('#d8cdb8') + r(6, 11, 36, 21, '#f6f7f8', 1.5) + r(6, 11, 36, 3, '#3a8a5b') + r(6, 14, 36, 2.4, '#e07a30') + r(10, 19, 12, 13, GLASS, 1) + l('M16 19v13', '#7fb0c4', 1) + r(26, 19, 13, 8, GLASS, 1) + r(15, 4, 18, 7, '#3a8a5b', 1.5) + `<text x="24" y="9.8" font-size="6" font-weight="800" text-anchor="middle" fill="#fff">24H</text>`,
  forest: ground() + tree(12, 25, 6, '#4f8f52') + tree(36, 25, 6, '#4f8f52') + tree(24, 25, 8.4, '#2f6f43'),
  stadium: ground('#cfc8bb') + `<ellipse cx="24" cy="19" rx="21" ry="12" fill="#b9bfc9"/><ellipse cx="24" cy="17" rx="21" ry="11" fill="#e4e8ee"/><ellipse cx="24" cy="17.6" rx="14" ry="6.6" fill="#5fa456"/><path d="M24 11v13M14 17.6h20" stroke="#fff" stroke-width="1"/><ellipse cx="24" cy="17.6" rx="3" ry="1.7" fill="none" stroke="#fff"/>` + l('M6 10V3M42 10V3', '#7d8490', 1.6) + r(3, 1, 6, 3, '#ffe28a') + r(39, 1, 6, 3, '#ffe28a'),
  tv: ground('#cfc8bb') + r(9, 14, 22, 18, '#8f78b8', 1) + windows(12, 17, 4, 3) + l('M36 32l4-28 4 28M37.4 22h5.2M38.4 14h3.2', '#c65b3f', 1.7) + c(40, 4, 1.8, '#ff6b4a') + l('M35.5 5a6 6 0 0 1 0-4M44.5 5a6 6 0 0 0 0-4', '#c65b3f', 1.2) + r(14, 8, 12, 6, '#4b3f63', 1) + p('M18.4 9.2v3.6l3.6-1.8Z', '#fff'),
  business: ground('#cfc8bb') + r(8, 9, 12, 23, '#5f7fae', 1) + windows(10, 12, 2, 4) + r(22, 3, 13, 29, '#486894', 1) + windows(24.4, 6, 2, 5) + r(36, 15, 8, 17, '#7d99c4', 1) + windows(38, 18, 1, 3),
  cheese: factory('#f0dfb6', '#caa04a') + p('M12 29l12-8 4 8Z', '#f9c93f') + r(12, 28, 16, 3, '#e5a920') + c(21, 27, 1.2, '#d9961a') + c(17.6, 29.4, 0.9, '#c98813'),
  furniture: factory('#e3c6a4', '#99603a') + l('M16 19v11M16 25h9v5M25 25v5', '#6d4022', 2.2) + r(15, 23.6, 11, 2.2, '#8d5631', 1),
  mine: ground('#b7ab97') + p('M3 32 17 7l7 9 6-7 15 23Z', '#8b8f98') + p('M17 7l7 9-4 2-4-4-4 3Z', '#c9cdd4') + p('M16 32v-7a7 7 0 0 1 14 0v7Z', '#3c3a3a') + l('M16 32v-7a7 7 0 0 1 14 0v7', '#9c6b3f', 2) + r(19, 27, 9, 4, '#d5a43a', 1) + c(21, 32, 1.4, '#222') + c(26, 32, 1.4, '#222'),
  family: shop('#f4e3cf', '#c4473a', '#ffe9b5') + c(24, 6, 5.4, '#fff') + l('M21.8 3v2.4M23.2 3v2.4M22.5 5.4V9M26 3v6M26 3q1.6 1 0 3.4', '#b8453a', 0.9),
  orchard: ground() + r(22, 20, 4, 12, WOOD) + c(16, 16, 8, '#4f9a4e') + c(32, 16, 8, '#4f9a4e') + c(24, 11, 9.6, '#5fae5b') + [[15, 15], [22, 9], [30, 11], [34, 18], [24, 17]].map(([x, y]) => c(x!, y!, 2.3, '#d9402f')).join(''),
  market: ground('#d8cdb8') + l('M9 12v20M39 12v20', WOOD, 2) + [0, 1, 2, 3, 4, 5].map((i) => p(`M${7.5 + i * 5.5} 6h5.5v6a2.75 2.75 0 0 1-5.5 0Z`, i % 2 ? '#fff' : '#5a9e57')).join('') + r(7, 23, 34, 8, '#b98450', 1) + [12, 17, 22].map((x) => c(x, 22, 2.7, '#e2632f')).join('') + [28, 32.6, 37].map((x) => c(x, 22, 2.5, '#7fb94a')).join(''),
  sushi: ground('#d8cdb8') + r(6, 24, 36, 4, '#a8703f', 1.5) + r(10, 28, 3, 4, '#7d4f29') + r(35, 28, 3, 4, '#7d4f29') + `<ellipse cx="24" cy="20" rx="14" ry="5.6" fill="#fffdf6"/>` + p('M9 17q15-12 30 0-3 5-15 4.4T9 17Z', '#f0784f') + l('M17 11.6l-2.4 6M24 10.2l-1.6 7.6M31 11.8l-1 6.4', '#ffd0b8', 1.5),
  garden: ground() + flower(10, 19, '#e8637a') + flower(19, 15, '#f29ec0') + flower(28.6, 20, '#9d7bd8') + flower(38, 16, '#ef8a4a'),
  florist: shop('#f7e6ec', '#d9668c') + flower(19, 4.4, '#e8637a') + flower(29, 4.4, '#9d7bd8'),
  pizza: ground('#d8cdb8') + p('M6 11q18-9 36 0L24 34Z', '#f6c64f') + p('M5 11q19-10.4 38 0l-2 3.4q-17-8.4-34 0Z', '#c98440') + c(18, 17, 2.6, '#c9402f') + c(28, 16, 2.6, '#c9402f') + c(24, 24, 2.5, '#c9402f') + c(23.4, 17.6, 1, '#4f8f52'),
  publisher: ground('#cfc8bb') + r(7, 10, 34, 22, '#7f5a9d', 1.5) + p('M12 15q6-2 12 1 6-3 12-1v12q-6-2-12 1-6-3-12-1Z', '#fffdf6') + l('M24 16v12M15 18.4l6 .8M15 21.6l6 .8M27 19.2l6-.8M27 22.4l6-.8', '#9b8aa8', 1) + r(19, 4, 10, 6, '#5d3f78', 1),
  mackerel: boat('#c7543f', l('M22 21V7', '#7b5a3c', 2) + p('M23.4 7.4 35 19H23.4Z', '#fff')) + p('M12 15q5-5 9 0-4 5-9 0Zm-3-2.6L12 15l-3 2.6Z', '#5b8fb0'),
  burger: ground('#d8cdb8') + p('M10 15a14 10 0 0 1 28 0Z', '#dd9a45') + r(9, 15, 30, 3, '#6fab4a', 1.5) + r(10, 18, 28, 2.4, '#f6c64f') + r(10, 20.2, 28, 4.6, '#7a4526', 2) + p('M10 25h28v2a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4Z', '#dd9a45') + [[18, 10], [24, 8.4], [30, 10.4]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="1.3" ry=".8" fill="#fff3d6"/>`).join(''),
  tax: ground('#cfc8bb') + p('M5 13 24 3l19 10Z', '#8c6fae') + r(6, 13, 36, 3, '#e9e4ef') + [9, 17, 25, 33].map((x) => r(x, 16, 5, 13, '#f5f2f8', 0.6)).join('') + r(5, 29, 38, 3, '#d5cddd') + c(24, 9, 2.4, '#f2c14b'),
  warehouse: ground('#cfc8bb') + p('M4 15 24 5l20 10v17H4Z', '#cc8f4f') + p('M2.6 15.4 24 4.4l21.4 11-1.2 2.2L24 7.4 3.8 17.6Z', '#8a5a34') + r(12, 19, 24, 13, '#6d4527') + r(14, 24, 8, 8, '#e3b36c') + r(24, 24, 9, 8, '#d49d53') + l('M18 24v8M28.4 24v8', '#a8743a', 1),
  tuna: boat('#2f5f8f', r(25, 12, 10, 9, '#fff', 1) + r(27, 14, 6, 3, GLASS) + l('M20 21V6l-12 9', '#7b5a3c', 1.6) + r(29, 7, 4, 5, '#d9553c')) + p('M4 13q6-6 12 0-6 6-12 0Zm14-3.4L15.4 13l2.6 3.4Z', '#4c6f94'),
}

export const MARK_ART: Record<MarkId | 'cityhall', string> = {
  station: ground('#cfc8bb') + p('M6 14 24 4l18 10Z', '#b5573f') + r(8, 14, 32, 10, '#f1e2c8') + c(24, 13, 3.4, '#fff') + l('M24 11.4V13l1.2.8', '#5b4630', 1) + r(10, 20, 28, 10, '#3f77ad', 3) + r(13, 22.4, 6, 4, GLASS, 1) + r(21, 22.4, 6, 4, GLASS, 1) + r(29, 22.4, 6, 4, GLASS, 1) + l('M6 32h36', '#75685a', 1.6),
  mall: ground('#cfc8bb') + r(5, 13, 38, 19, '#f0c36a', 1.5) + r(5, 13, 38, 4, '#d9803a') + windows(9, 20, 3, 2) + windows(29, 20, 3, 2) + r(20, 20, 8, 12, GLASS) + p('M17 5h14l1.6 9H15.4Z', '#c4473a') + l('M20.6 7V5.4a3.4 3.4 0 0 1 6.8 0V7', '#fff', 1.3),
  park: ground() + l('M24 16 15 32M24 16l9 16', '#7a5b9c', 2) + `<circle cx="24" cy="15" r="11.6" fill="none" stroke="#8c6fae" stroke-width="1.8"/>` + l('M24 3.4v23.2M12.4 15h23.2M15.8 6.8l16.4 16.4M32.2 6.8 15.8 23.2', '#c3b2d8', 1) + [[24, 3.4], [32.2, 6.8], [35.6, 15], [32.2, 23.2], [24, 26.6], [15.8, 23.2], [12.4, 15], [15.8, 6.8]].map(([x, y], i) => c(x!, y!, 2.4, ['#e0553f', '#f2b63d', '#4f9a4e', '#3f8bc4'][i % 4]!)).join('') + c(24, 15, 2.2, '#5d3f78'),
  radio: ground() + l('M24 4 15 32M24 4l9 28M21.4 12h5.2M19.4 18.6h9.2M17.2 25.4h13.6M21.4 12l7.2 6.6M26.6 12l-7.2 6.6M19.4 18.6l11.4 6.8M28.6 18.6l-11.4 6.8', '#c4473a', 1.6) + c(24, 3.6, 2, '#ff6b4a') + l('M18.6 7a7.4 7.4 0 0 1 0-6.4M29.4 7a7.4 7.4 0 0 0 0-6.4M15.4 8.6a11.4 11.4 0 0 1 0-9M32.6 8.6a11.4 11.4 0 0 0 0-9', '#e8a33d', 1.3),
  harbor: `<path d="M0 30q4-3 8 0t8 0 8 0 8 0 8 0 8 0v6H0Z" fill="#6fb2d8"/>` + r(4, 24, 22, 6, '#b9ab93') + l('M12 24V6h22M12 11l8-5M12 6l-5 5v3', '#e08a2e', 2.2) + l('M30 6v8', '#6f675c', 1.2) + r(26, 14, 8, 5, '#c4473a') + r(27, 23, 8, 5, '#3f77ad') + r(35.6, 23, 8, 5, '#4f9a4e') + r(24, 28, 21, 2.6, '#54606d', 1),
  airport: ground('#cfc8bb') + r(9, 13, 6, 19, '#dfe5ec') + p('M5 6h14l-2 7H7Z', '#5b7fa8') + r(7.4, 7.6, 9.2, 3, GLASS) + r(15, 24, 28, 8, '#eef2f6', 1) + windows(18, 26, 6, 1) + p('M22 17l18-9q3-1 3.6.4T41 12L30 17l-2 5-2.4 1 .4-4-3 .6Z', '#fff') + l('M22 17l18-9q3-1 3.6.4T41 12L30 17l-2 5-2.4 1 .4-4-3 .6Z', '#5b7fa8', 1),
  cityhall: ground('#cfc8bb') + r(7, 17, 34, 15, '#f1e6d2', 1) + p('M16 17 24 10l8 7Z', '#5f7fae') + r(22, 4, 4, 8, '#e3d4b8') + p('M21 5l3-4 3 4Z', '#5f7fae') + [10, 16, 29, 35].map((x) => r(x, 21, 3, 6, GLASS)).join('') + r(21.5, 22, 5, 10, WOOD, 1),
}
