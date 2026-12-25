/**
 * 过年的摆设：顶栏底下的一排挂签、灯绳上的红灯笼、卡片角上的窗花、雪花和梅枝。天还下着雪，灯笼和春联顶上都积了一层。
 *
 * 图都是代码里的矢量，写进 CSS 变量给样式用，平时一份也不下载；什么时候挂、什么时候收由 season.ts 决定，档期在 festival.ts。
 * 都是不动、不挡点击的背景，不占版面。
 */
const INK = '#211b16'
const art = (w: number, h: number, body: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)}")`

/** 挂签：一红一金轮着挂，中间镂一枚铜钱或一个方胜 */
function pennants(dark: boolean) {
  const flag = (x: number, fill: string, edge: string, cut: string) => `<g transform="translate(${x})"><path d="M1.500 0H36.500V11L28 17.500 19 11.500 10 17.500 1.500 11Z" fill="${fill}" stroke="${edge}" stroke-width="1"/>${cut}</g>`
  const coin = '<circle cx="19" cy="5.800" r="3.100" fill="#f6d365"/><path d="M17.900 4.700h2.200v2.200h-2.200Z" fill="#c3331b"/><path d="M8.500 3.200l2.400 2.600-2.400 2.600-2.400-2.600ZM29.500 3.200l2.400 2.600-2.400 2.600-2.400-2.600Z" fill="#f6d365"/>'
  const knot = '<path d="M19 2.200l3.600 3.600-3.600 3.600-3.600-3.600Z" fill="none" stroke="#b5301a" stroke-width="1.400"/><circle cx="8.500" cy="5.800" r="1.500" fill="#b5301a"/><circle cx="29.500" cy="5.800" r="1.500" fill="#b5301a"/>'
  return art(76, 18, `<g${dark ? ' opacity=".86"' : ''}>${flag(0, '#d43c22', '#8f2411', coin)}${flag(38, '#f0b942', '#a8741a', knot)}</g>`)
}
const LANTERN = `<path d="M16 0v7" stroke="#c4821a" stroke-width="2"/><g stroke="${INK}" stroke-linejoin="round"><ellipse cx="16" cy="18" rx="13.500" ry="11" fill="#d43c22" stroke-width="1.800"/><path d="M10.500 6.500h11v3.200h-11ZM10.500 26.300h11v3.200h-11Z" fill="#f0b942" stroke-width="1.500"/></g><path d="M16 7.500v21M10 8.800Q4.500 18 10 27.200M22 8.800Q27.500 18 22 27.200" fill="none" stroke="#f6d365" stroke-width="1.200"/><path d="M8 13q1-2.500 3-3.500" fill="none" stroke="#ffd9c9" stroke-width="1.600" stroke-linecap="round"/><path d="M12.500 30v7M16 30v9.500M19.500 30v7" stroke="#d43c22" stroke-width="1.800" stroke-linecap="round"/><path d="M5.500 12.800Q5.800 8.200 9.800 8.300 10.500 4.800 14 5.600 16 3.400 18.400 5.500 22 4.800 22.500 8.300 26.400 8.300 26.500 12.800 23.800 10.600 20.600 12.200 16.400 10 12.200 12.200 8.600 10.600 5.500 12.800Z" fill="#fffdf7" stroke="#7fa6c8" stroke-width="1" stroke-linejoin="round"/>`
/** 横着的一条积雪，压在春联顶上 */
const SNOW = '<path d="M1 12Q0 6 6 6.500 9 1 16 3.500 22-.500 29 2.500 36 0 41 4 48 2 50 7 55 7 54.500 12 49 9.500 45 12.500 39 9 33 12 27 9.500 21 12.500 15 9.500 10 12 5 10 1 12Z" fill="#fffdf7" stroke="#7fa6c8" stroke-width="1" stroke-linejoin="round"/>'

/** 窗花：以角为圆心，一瓣一瓣转出去，只露四分之一 */
function flower(red: string) {
  const ring = (count: number, petal: string) => Array.from({ length: count }, (_, i) => `<g transform="rotate(${(360 / count) * i})">${petal}</g>`).join('')
  return `<g fill="none" stroke="${red}" stroke-width="1.500" stroke-linejoin="round" stroke-linecap="round"><circle r="13"/><circle r="17"/><circle r="52"/>${ring(12, '<path d="M0 17C-7 25-6 34 0 40 6 34 7 25 0 17Z"/><path d="M0 24v9"/><path d="M-5 45 0 40l5 5"/>')}${ring(24, '<path d="M-6.800 51.500Q0 62 6.800 51.500"/><path d="M0 59v3"/>')}</g><g fill="${red}">${ring(12, '<circle cy="47.500" r="1.500"/>')}</g>`
}
/** 梅枝：贴着左边和底边长，让开卡片上的字 */
function plum(wood: string, bloom: string, heart: string) {
  const open = (x: number, y: number, k: number) => `<g transform="translate(${x} ${y}) scale(${k})"><g fill="${bloom}">${[0, 72, 144, 216, 288].map((a) => `<circle cy="-4.600" r="3.900" transform="rotate(${a})"/>`).join('')}</g><circle r="1.900" fill="${heart}"/></g>`
  return `<path d="M-3 98Q3 76 4 58T9 26M1 82Q10 92 30 93T78 94M4 52Q-1 44 2 38" fill="none" stroke="${wood}" stroke-width="2.400" stroke-linecap="round"/>${open(6, 60, 0.82)}${open(9, 27, 0.7)}${open(26, 92, 0.78)}${open(58, 93, 0.62)}<g fill="${bloom}"><circle cx="3" cy="42" r="2.300"/><circle cx="42" cy="95" r="2.200"/><circle cx="78" cy="94" r="2.400"/></g>`
}

/** 六角雪花 */
const flake = (x: number, y: number, r: number, color: string) => `<g transform="translate(${x} ${y}) rotate(${x})" fill="none" stroke="${color}" stroke-width="1.200" stroke-linecap="round">${[0, 60, 120, 180, 240, 300].map((a) => `<path d="M0 0V${-r}M0 ${-r * 0.58}l${-r * 0.28} ${-r * 0.24}M0 ${-r * 0.58}l${r * 0.28} ${-r * 0.24}" transform="rotate(${a})"/>`).join('')}</g>`

const HUNG = ['--feast-pennant', '--feast-lantern', '--feast-snow', '--feast-tex-tr', '--feast-tex-bl', '--feast-corner'] as const
export function hang(dark: boolean) {
  const root = document.documentElement, red = dark ? 'rgba(240, 116, 90, .3)' : 'rgba(206, 52, 28, .26)', gold = dark ? 'rgba(230, 185, 79, .5)' : 'rgba(196, 130, 26, .42)'
  const flecks = [[96, 12], [78, 26], [112, 58], [140, 82], [58, 9], [126, 70]].map(([x, y], i) => `<path d="M${x} ${y}h${2 + (i % 3)}v2h-${2 + (i % 3)}Z" fill="${gold}" transform="rotate(${i * 37} ${x} ${y})"/>`).join('')
  const ice = dark ? 'rgba(200, 226, 248, .42)' : 'rgba(110, 158, 204, .46)', flakes = flake(88, 20, 8, ice) + flake(150, 74, 7, ice) + flake(108, 40, 5, ice)
  const vars: Record<(typeof HUNG)[number], string> = {
    '--feast-pennant': pennants(dark), '--feast-lantern': art(32, 40, LANTERN), '--feast-snow': art(55, 14, SNOW),
    '--feast-tex-tr': art(168, 112, `<g transform="translate(168)">${flower(red)}</g>${flecks}${flakes}`),
    '--feast-tex-bl': art(148, 98, plum(dark ? 'rgba(190, 150, 120, .2)' : 'rgba(107, 78, 56, .22)', dark ? 'rgba(245, 130, 140, .3)' : 'rgba(222, 84, 92, .32)', gold)),
    '--feast-corner': art(130, 130, `<g transform="translate(65 65)" opacity=".62">${flower(red)}</g>`),
  }
  root.dataset.feast = ''
  for (const key of HUNG) root.style.setProperty(key, vars[key])
}
export function takeDown() {
  const root = document.documentElement
  delete root.dataset.feast
  for (const key of HUNG) root.style.removeProperty(key)
}
