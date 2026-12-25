/**
 * 四季桌布：对局桌面四边绣的一圈花边，春樱、夏浪、秋枫、冬雪，一针一个小叉。
 *
 * 只画一小块九宫格（四个角加四条边），由 border-image 沿桌边铺开：桌面多大都不用重画，也没有逐帧开销。
 * 画在桌布这一层，棋盘、桌景、字都压在它上面。
 */
import { SEASONS, type Season } from './season'

/** 一针几像素；花样每行几针，一行一个字符：大写是主色，小写是配色，点是空的 */
const STITCH = 2.6, DPR = 2
export const ROWS = 11
const MOTIF: Record<Season, { edge: string[]; corner: string[] }> = {
  spring: {
    edge: [
      '......................',
      '...A.A................',
      '..AA.AA...........a...',
      '..AAbAA..........aaa..',
      '...bbb......b.....a...',
      '.AAAbAAA...bb.........',
      '.AA.A.AA..bb....a.....',
      '...AAA.........aaa....',
      '...A.A..........a.....',
      '......................',
      'b.b.b.b.b.b.b.b.b.b.b.',
    ],
    corner: [
      '...........',
      '...AA.AA...',
      '..AAA.AAA..',
      '..AAAbAAA..',
      '.A..bbb..A.',
      'AAAbbbbbAAA',
      'AAA.bbb.AAA',
      '.A.AAbAA.A.',
      '...AA.AA...',
      '...A...A...',
      '...........',
    ],
  },
  summer: {
    edge: [
      '......................',
      '.....AAAA.............',
      '...AA....A............',
      '..A...AA..A......a....',
      '..A..A..A.A.....a.a...',
      '.A...A....A......a....',
      '.A....A..A.........AAA',
      'A......AA........AA...',
      '......bb.......AA..bb.',
      'bbbbbb..bbbbbbb..bb..b',
      '......................',
    ],
    corner: [
      '...........',
      '..AAAAAAA..',
      '.A.......A.',
      'A..AAAAA..A',
      'A.A.....A.A',
      'A.A.bbb.A.A',
      'A.A.b.b.A.A',
      'A..A..b.A.A',
      '.A....b.A.A',
      '..AAAA..A..',
      '...........',
    ],
  },
  autumn: {
    edge: [
      '......................',
      '.....A................',
      '..A.AAA.A.......b.....',
      '..AAAAAAA......bbb....',
      '...AAAAA......bbbbb...',
      'A.AAAAAAA.A..bbbbbbb..',
      'AAAAAAAAAAA...bbabb...',
      '..AAAaAAA.......a.....',
      '....AaA..........a....',
      '.....a................',
      'a.a.a.a.a.a.a.a.a.a.a.',
    ],
    corner: [
      '...........',
      '.....A.....',
      '..A.AAA.A..',
      '..AAAAAAA..',
      '...AAAAA...',
      'A.AAAaAAA.A',
      'AAAAAaAAAAA',
      '..AAAaAAA..',
      '....AaA....',
      '.....a.....',
      '...........',
    ],
  },
  winter: {
    edge: [
      '......................',
      '.....A................',
      '..A..A..A.............',
      '...A.A.A........b.....',
      '....AAA........bbb....',
      '.AAAAbAAAA....bb.bb...',
      '....AAA........bbb....',
      '...A.A.A........b.....',
      '..A..A..A.............',
      '.....A................',
      'b.b.b.b.b.b.b.b.b.b.b.',
    ],
    corner: [
      '.....A.....',
      '..A.AAA.A..',
      '...A.A.A...',
      '.A..AAA..A.',
      '.AA.AbA.AA.',
      'AAAAbbbAAAA',
      '.AA.AbA.AA.',
      '.A..AAA..A.',
      '...A.A.A...',
      '..A.AAA.A..',
      '.....A.....',
    ],
  },
}
/** 过年那几天：四边绣灯笼和小结，四角一枚铜钱 */
export const SPRING_MOTIF = {
  edge: [
    '....a.................',
    '...aaa................',
    '..AAAAA.........a.....',
    '.AAaAaAA.......aAa....',
    '.AAaAaAA......aAAAa...',
    '.AAaAaAA.......aAa....',
    '..AAAAA.........a.....',
    '...aaa..........A.....',
    '...A.A.........A.A....',
    '...A.A................',
    'a.a.a.a.a.a.a.a.a.a.a.',
  ],
  corner: [
    '...........',
    '....AAA....',
    '..AAA.AAA..',
    '..A..a..A..',
    '.AA.aaa.AA.',
    '.A.aa.aa.A.',
    '.AA.aaa.AA.',
    '..A..a..A..',
    '..AAA.AAA..',
    '....AAA....',
    '...........',
  ],
}
/** 主色、配色；深浅各一套，都压到「注意看才发现」 */
const THREAD: Record<Season | 'eve', { light: [string, string]; dark: [string, string] }> = {
  spring: { light: ['rgba(214,84,120,.19)', 'rgba(196,130,26,.19)'], dark: ['rgba(245,150,178,.13)', 'rgba(230,174,71,.12)'] },
  summer: { light: ['rgba(45,110,160,.18)', 'rgba(74,154,148,.2)'], dark: ['rgba(125,185,226,.13)', 'rgba(110,190,180,.12)'] },
  autumn: { light: ['rgba(201,86,40,.18)', 'rgba(190,130,30,.2)'], dark: ['rgba(239,138,86,.13)', 'rgba(230,180,84,.12)'] },
  winter: { light: ['rgba(78,128,176,.2)', 'rgba(190,90,60,.15)'], dark: ['rgba(190,220,246,.12)', 'rgba(239,150,110,.11)'] },
  eve: { light: ['rgba(206,52,28,.2)', 'rgba(190,130,30,.26)'], dark: ['rgba(240,116,90,.16)', 'rgba(230,185,79,.16)'] },
}

/** 花边的宽度，九宫格一格的边长 */
export const BAND = Math.round(ROWS * STITCH)
/** 每季的花样，单测用来核对尺寸 */
export const motifs = () => SEASONS.map((season) => ({ season, ...MOTIF[season] }))

function draw(season: Season | 'eve', dark: boolean): string {
  const { edge, corner } = season === 'eve' ? SPRING_MOTIF : MOTIF[season], [main, accent] = THREAD[season][dark ? 'dark' : 'light'], step = BAND / ROWS, long = edge[0]!.length * step, side = BAND * 2 + long
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')
  if (!c) return 'none'
  canvas.width = canvas.height = Math.round(side * DPR)
  c.scale(canvas.width / side, canvas.width / side)
  c.lineWidth = 0.9
  c.lineCap = 'round'
  /** 从 (x, y) 起绣一块，turn 是绕这块自己转几个直角 */
  const sew = (rows: string[], x: number, y: number, turn: number, w: number) => {
    c.save()
    c.translate(x, y)
    // 四条边都让花的底朝着棋盘，像真的桌布一样绕一圈
    if (turn === 1) { c.translate(BAND, 0); c.rotate(Math.PI / 2) } else if (turn === 2) { c.translate(w, BAND); c.rotate(Math.PI) } else if (turn === 3) { c.translate(0, w); c.rotate(-Math.PI / 2) }
    for (const [j, row] of rows.entries()) for (const [i, thread] of [...row].entries()) {
      if (thread === '.') continue
      const a = i * step + step * 0.16, b = j * step + step * 0.16, d = step * 0.68
      c.strokeStyle = thread === thread.toUpperCase() ? main : accent
      c.beginPath()
      c.moveTo(a, b); c.lineTo(a + d, b + d)
      c.moveTo(a + d, b); c.lineTo(a, b + d)
      c.stroke()
    }
    c.restore()
  }
  const far = BAND + long
  sew(edge, BAND, 0, 0, long)
  sew(edge, far, BAND, 1, long)
  sew(edge, BAND, far, 2, long)
  sew(edge, 0, BAND, 3, long)
  for (const [x, y, turn] of [[0, 0, 0], [far, 0, 1], [far, far, 2], [0, far, 3]] as const) sew(corner, x, y, turn, BAND)
  return `url(${canvas.toDataURL('image/png')})`
}

const cache = new Map<string, string>()
/** 当季花边的两套图，写成 CSS 变量给桌面用；季节关掉时不给，桌布就是素的 */
export function clothOf(season: Season | 'eve' | null): Record<string, string> | undefined {
  if (!season) return undefined
  const one = (dark: boolean) => { const key = `${season}-${dark}`; if (!cache.has(key)) cache.set(key, draw(season, dark)); return cache.get(key)! }
  return { '--cloth-light': one(false), '--cloth-dark': one(true) }
}
