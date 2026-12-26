/**
 * 名局翻页书：一局的最后十步，一步一页，画成线装小册子的样子；翻的时候看的是它，发出去的长图也是它。
 *
 * 盘面由 boardShot.ts 照下来，这里只管排版。照不出盘面的页换成文字版：大字解说加封面画，一样是一张完整的图。
 */
import { palSvg } from '../components/games/palArt'
import { coverUrl } from '../components/games/GameArt.vue'
import { inWeChat, holdToSave } from '../design-system/wechat'
import type { RoomKind } from '../games/catalog'
import type { GameModule } from '../games/core/registry'
import { rebuild, type ReplayData } from '../games/core/session'
import type { PlayerInfo, Seat } from '../games/core/types'
import { wrapText } from './clipping'
import { drawSeal, paperGround } from './paper'

export const PAGE_W = 1000, PAGE_H = 1440, MOST = 10
/** 盘面的画幅。再宽一点，不少棋盘会换成横版，发到手机上字就小得看不清了 */
export const SHOT_W = 500, SHOT_H = 600
/** 笔迹没有进日志，复盘里画板永远是空的：不照，直接用文字版 */
const NO_BOARD = new Set<RoomKind>(['draw'])
export const hasBoard = (kind: RoomKind) => !NO_BOARD.has(kind)

export interface BookPlayer { player: PlayerInfo; score?: number; win: boolean }
export interface BookInfo { kind: RoomKind; name: string; at: number; headline: string; reason: string; players: BookPlayer[] }
/** n 是第几步，0 表示没有步骤、只有终局这一页；seat 是谁走的，view 是从谁的视角看（空的是全明牌，和复盘一样） */
export interface BookStep { n: number; seat: Seat | null; text: string; state: unknown; view: Seat | null }
export interface Page { blob: Blob; url: string; label: string }

/** 封面上写谁赢了。要发给别人看，不能写「你赢了」；没登录的人名字就叫「你」，那就只好这么写 */
export function winLine(players: BookPlayer[], cooperative = false): string {
  if (cooperative) return players.some(p => p.win) ? '合作成功' : '挑战失败'
  const winners = players.filter((p) => p.win).map((p) => p.player.name)
  if (!winners.length) return '这一局结束了'
  if (winners.length > 1 && winners.length === players.length) return '平局'
  if (winners.length === 1 && winners[0] === '你') return '你赢了'
  return `${winners.slice(0, 3).join('、')}${winners.length > 3 ? `等 ${winners.length} 人` : ''}获胜`
}

/** 从日志里取最后几步。日志重放不到终局（比如规则改过版），就不能说是「最后十步」，返回 null */
export function lastSteps(module: GameModule, data: ReplayData, say: (state: unknown, seat: Seat, action: unknown) => string | undefined, most = MOST): BookStep[] | null {
  const states = rebuild(module, data), end = states.length - 1
  if (!end || !module.engine.result(states[end])) return null
  const from = Math.max(1, end - most + 1)
  return Array.from({ length: end - from + 1 }, (_, i) => {
    const n = from + i, { seat, action } = data.log[n - 1]!
    return { n, seat, text: say(states[n - 1], seat, action) || `第 ${n} 步`, state: states[n], view: null }
  })
}

// ---------------- 画笔 ----------------

const INK = '#211b16', SOFT = '#63584c', FAINT = '#8a7d6c', CARD = '#fffdf7', EDGE = '#d6cab4', CINNABAR = '#d94a2b', DEEP = '#a63218', BRASS = '#c4821a'
const SERIF = '"Songti SC", "Noto Serif SC", serif', SANS = '-apple-system, "SF Pro Text", "PingFang SC", "Microsoft YaHei", sans-serif'
const SEATS = ['#d94a2b', '#2d6699', '#2d7353', '#c4821a', '#e66487', '#8a5a7c']
/** 书脊宽、正文左右边 */
const SPINE = 58, LEFT = 92, RIGHT = PAGE_W - 44, WIDE = RIGHT - LEFT
const PHOTO = { x: LEFT, y: 134, w: WIDE, h: Math.round((WIDE * SHOT_H) / SHOT_W) }

function pen(c: CanvasRenderingContext2D) {
  const font = (size: number, weight = 400, serif = false) => { c.font = `${weight} ${size}px ${serif ? SERIF : SANS}` }
  const text = (s: string, x: number, y: number, color: string, align: CanvasTextAlign = 'left') => { c.fillStyle = color; c.textAlign = align; c.fillText(s, x, y) }
  const wide = (s: string) => c.measureText(s).width
  const clip = (s: string, width: number) => {
    if (wide(s) <= width) return s
    let out = [...s]
    while (out.length && wide(`${out.join('')}…`) > width) out = out.slice(0, -1)
    return `${out.join('')}…`
  }
  /** 从大到小试，直到 most 行放得下；最小一号还放不下就截断 */
  const fit = (s: string, width: number, sizes: Array<[size: number, most: number]>, weight = 800, serif = true) => {
    for (const [size, most] of sizes) { font(size, weight, serif); const lines = wrapText(s, width, wide); if (lines.length <= most) return { size, lines } }
    const [size, most] = sizes.at(-1)!
    return { size, lines: wrapText(s, width, wide, most) }
  }
  return { font, text, wide, clip, fit }
}
function sheetOf(w: number, h: number) {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')
  canvas.width = w
  canvas.height = h
  if (!c) throw new Error('浏览器内存不足，没有画出来')
  return { canvas, c }
}
const jpeg = (canvas: HTMLCanvasElement, quality = 0.9) => new Promise<Blob>((ok, bad) => canvas.toBlob((b) => (b ? ok(b) : bad(new Error('图片生成失败，请重试'))), 'image/jpeg', quality))

/** 图取不到就空着，不拖住整本书 */
function load(url: string | undefined | null, ms = 4000): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null)
  const img = new Image()
  // 头像可能在别的域名，不带跨域许可会让整张画布无法导出
  if (!url.startsWith('data:') && !url.startsWith('blob:')) img.crossOrigin = 'anonymous'
  img.src = url
  return Promise.race([img.decode().then(() => img, () => null), new Promise<null>((r) => setTimeout(r, ms, null))])
}
/** AI 牌友画自己的脸，真人用头像 */
const faceUrl = (p: PlayerInfo, win: boolean) => {
  const art = p.kind === 'ai' ? palSvg(p.name, win ? 'win' : 'calm') : ''
  return art ? `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="-2 -2 68 68">${art}</svg>`)}` : p.avatar
}
function drawFace(c: CanvasRenderingContext2D, p: PlayerInfo, img: HTMLImageElement | null, x: number, y: number, size: number) {
  if (img && p.kind === 'ai') { c.drawImage(img, x, y, size, size); return }
  const r = size / 2
  c.save()
  c.beginPath()
  c.arc(x + r, y + r, r, 0, Math.PI * 2)
  c.fillStyle = SEATS[p.seat % SEATS.length]!
  c.fill()
  c.clip()
  if (img?.naturalWidth) { const side = Math.min(img.naturalWidth, img.naturalHeight); c.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, x, y, size, size) } else {
    const { font, text } = pen(c)
    font(size * 0.46, 700)
    c.textBaseline = 'middle'
    text([...p.name][0]?.toUpperCase() ?? '?', x + r, y + r * 1.05, CARD, 'center')
    c.textBaseline = 'alphabetic'
  }
  c.restore()
}
/** 线装的书脊：一道深色压边，一根线穿五个眼 */
function spine(c: CanvasRenderingContext2D, cover: boolean) {
  c.fillStyle = cover ? DEEP : '#eadfca'
  c.fillRect(0, 0, SPINE, PAGE_H)
  const shade = c.createLinearGradient(SPINE, 0, SPINE + 34, 0)
  shade.addColorStop(0, 'rgba(38,28,16,.2)')
  shade.addColorStop(1, 'rgba(38,28,16,0)')
  c.fillStyle = shade
  c.fillRect(SPINE, 0, 34, PAGE_H)
  c.strokeStyle = cover ? '#f6e3c2' : CINNABAR
  c.lineWidth = 4
  c.beginPath()
  c.moveTo(SPINE - 16, 0)
  c.lineTo(SPINE - 16, PAGE_H)
  for (let i = 0; i < 5; i++) { const y = 110 + i * ((PAGE_H - 220) / 4); c.moveTo(0, y); c.lineTo(SPINE - 16, y) }
  c.stroke()
}
/** 一张贴上去的相片：白边、投影，两角压着和纸胶带。画的人把左上角当原点 */
function mount(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, turn: number, draw: () => void) {
  c.save()
  c.translate(x + w / 2, y + h / 2)
  c.rotate(turn)
  c.translate(-w / 2, -h / 2)
  c.shadowColor = 'rgba(38,28,16,.34)'
  c.shadowBlur = 24
  c.shadowOffsetY = 9
  c.fillStyle = CARD
  c.fillRect(-12, -12, w + 24, h + 24)
  c.shadowColor = 'transparent'
  c.save()
  c.beginPath()
  c.rect(0, 0, w, h)
  c.clip()
  draw()
  c.restore()
  c.strokeStyle = 'rgba(33,27,22,.28)'
  c.lineWidth = 2
  c.strokeRect(0, 0, w, h)
  for (const [tx, ty, angle, color] of [[4, 2, -0.7, 'rgba(217,74,43,.5)'], [w - 4, 2, 0.7, 'rgba(230,174,71,.6)']] as const) {
    c.save()
    c.translate(tx, ty)
    c.rotate(angle)
    c.fillStyle = color
    c.fillRect(-58, -16, 116, 32)
    c.fillStyle = 'rgba(255,253,247,.24)'
    for (let i = -52; i < 58; i += 15) c.fillRect(i, -16, 6, 32)
    c.restore()
  }
  c.restore()
}
/** 矢量封面没有固有像素，按比例铺满再由外面裁 */
function cover(c: CanvasRenderingContext2D, img: HTMLImageElement | null, w: number, h: number) {
  c.fillStyle = '#f3ecde'
  c.fillRect(0, 0, w, h)
  if (!img?.naturalWidth) return
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight), iw = img.naturalWidth * k, ih = img.naturalHeight * k
  c.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih)
}
const dayOf = (at: number) => { const d = new Date(at); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}` }

// ---------------- 封面 ----------------

export const coverLabel = (info: BookInfo) => `封面：《${info.name}》，${dayOf(info.at)}，${info.headline}。${info.players.map(({ player, score }) => `${player.name}${score === undefined ? '' : ` ${score}`}`).join('，')}`
export async function paintCover(info: BookInfo, steps: BookStep[]): Promise<Blob> {
  const { canvas, c } = sheetOf(PAGE_W, PAGE_H), { font, text, wide, clip, fit } = pen(c)
  const [art, ...faces] = await Promise.all([load(coverUrl(info.kind)), ...info.players.map((p) => load(faceUrl(p.player, p.win)))])
  paperGround(c, PAGE_W, PAGE_H, '#f3e6cd')
  spine(c, true)

  // 题签：线装书左上角那条竖排的书名
  const name = [...info.name].slice(0, 9), slip = { x: 104, y: 84, w: 168, h: 640 }, size = Math.min(96, (slip.h - 150) / name.length / 1.1)
  c.fillStyle = CARD
  c.fillRect(slip.x, slip.y, slip.w, slip.h)
  c.strokeStyle = INK
  c.lineWidth = 6
  c.strokeRect(slip.x, slip.y, slip.w, slip.h)
  c.lineWidth = 2
  c.strokeRect(slip.x + 11, slip.y + 11, slip.w - 22, slip.h - 22)
  font(size, 900, true)
  const top = slip.y + (slip.h - 110 - name.length * size * 1.1) / 2
  // 竖排时冒号这类标点要转个身
  name.forEach((ch, i) => text(ch === '：' || ch === ':' ? '︰' : ch, slip.x + slip.w / 2, top + size * (0.92 + i * 1.1), INK, 'center'))
  drawSeal(c, slip.x + slip.w / 2, slip.y + slip.h - 74, 76, '谱')

  mount(c, 326, 112, 610, 381, 0.02, () => cover(c, art ?? null, 610, 381))
  const head = fit(info.headline, RIGHT - 322, [[64, 1], [52, 2]])
  let y = 594
  font(head.size, 800, true)
  for (const line of head.lines) { text(line, 322, y, DEEP); y += head.size * 1.24 }
  if (info.reason) {
    const why = fit(info.reason, RIGHT - 322, [[30, 2]], 500, false)
    y -= head.size * 1.24 - 48
    for (const line of why.lines) { text(line, 322, y, SOFT); y += 42 }
  }

  // 对手名单：五个人以内一列，再多分两列
  font(30, 800)
  text('这一桌', LEFT + 12, 806, CINNABAR)
  c.strokeStyle = 'rgba(38,30,22,.26)'
  c.lineWidth = 3
  c.setLineDash([12, 10])
  c.beginPath(); c.moveTo(LEFT + 124, 796); c.lineTo(RIGHT, 796); c.stroke()
  c.setLineDash([])
  const two = info.players.length > 5, w = two ? (WIDE - 24) / 2 : WIDE, row = 92
  info.players.slice(0, 10).forEach(({ player, score, win }, i) => {
    const x = LEFT + (two ? Math.floor(i / 5) * (w + 24) : 0), at = 832 + (two ? i % 5 : i) * row
    c.fillStyle = EDGE; c.beginPath(); c.roundRect(x, at + 5, w, row - 16, 22); c.fill()
    c.fillStyle = win ? '#fdf0d0' : CARD; c.beginPath(); c.roundRect(x, at, w, row - 16, 22); c.fill()
    c.strokeStyle = win ? BRASS : 'rgba(38,30,22,.18)'; c.lineWidth = 3; c.stroke()
    drawFace(c, player, faces[i] ?? null, x + 16, at + 9, 58)
    let right = x + w - 26
    if (score !== undefined) { font(38, 800); text(score.toLocaleString('en-US'), right, at + 52, INK, 'right'); right -= wide(score.toLocaleString('en-US')) + 18 }
    font(34, 750)
    const label = clip(player.name, right - x - 92 - (win ? 64 : 0))
    text(label, x + 92, at + 50, INK)
    if (win) { const s = x + 92 + wide(label) + 16; c.fillStyle = CINNABAR; c.beginPath(); c.roundRect(s, at + 20, 40, 38, 10); c.fill(); font(26, 800); text('胜', s + 20, at + 49, CARD, 'center') }
  })
  // 人少时下面空着一截：把最后一手写上
  const last = steps.at(-1), floor = 832 + info.players.length * row + 34
  if (last?.n && floor <= 1240) {
    const final = `${info.players.find((p) => p.player.seat === last.seat)?.player.name ?? ''}：${last.text}`
    font(30, 800)
    text('最后一手', LEFT + 12, floor, CINNABAR)
    c.strokeStyle = 'rgba(38,30,22,.26)'
    c.lineWidth = 3
    c.setLineDash([12, 10])
    c.beginPath(); c.moveTo(LEFT + 154, floor - 10); c.lineTo(RIGHT, floor - 10); c.stroke()
    c.setLineDash([])
    const words = fit(final, WIDE - 24, [[46, 1], [40, floor < 1160 ? 2 : 1]])
    words.lines.forEach((line, i) => { font(words.size, 800, true); text(line, LEFT + 12, floor + 64 + i * 54, INK) })
  }
  font(30, 700)
  text(dayOf(info.at), LEFT + 12, PAGE_H - 76, CINNABAR)
  font(26, 600)
  text(last?.n ? `共 ${last.n} 步，收着最后 ${steps.length} 步` : '收着终局这一页', LEFT + 12, PAGE_H - 36, SOFT)
  font(26, 600)
  text('方桌 · 名局翻页书', RIGHT, PAGE_H - 36, FAINT, 'right')
  return jpeg(canvas).finally(() => { canvas.width = 0 })
}

// ---------------- 一步一页 ----------------

export const stepLabel = (step: BookStep, players: PlayerInfo[]) => (step.n ? `第 ${step.n} 步，${step.seat === null ? '' : `${players[step.seat]?.name ?? ''}：`}${step.text}` : `终局：${step.text}`)
/** photo 为空就是文字版 */
export async function paintStep(info: BookInfo, players: PlayerInfo[], steps: BookStep[], index: number, photo: HTMLCanvasElement | null): Promise<Blob> {
  const { canvas, c } = sheetOf(PAGE_W, PAGE_H), { font, text, fit, clip } = pen(c), step = steps[index]!, last = index === steps.length - 1
  const who = step.seat === null ? null : players[step.seat] ?? null
  const [face, art] = await Promise.all([who ? load(faceUrl(who, last && info.players.some((p) => p.win && p.player.seat === who.seat))) : null, photo ? null : load(coverUrl(info.kind))])
  paperGround(c, PAGE_W, PAGE_H, '#faf5ea')
  spine(c, false)
  font(50, 900, true)
  text(step.n ? `第 ${step.n} 步` : '终局', LEFT, 90, INK)
  font(28, 700)
  if (step.n && !last) text(`倒数第 ${steps.length - index} 步`, RIGHT, 86, CINNABAR, 'right')

  if (photo) {
    mount(c, PHOTO.x, PHOTO.y, PHOTO.w, PHOTO.h, 0, () => {
      // 桌布的颜色，和对局里垫在棋盘底下的一样
      const felt = c.createRadialGradient(PHOTO.w / 2, PHOTO.h * 0.34, 0, PHOTO.w / 2, PHOTO.h * 0.34, PHOTO.h * 0.8)
      felt.addColorStop(0, '#f9f4ea')
      felt.addColorStop(1, '#ece4d4')
      c.fillStyle = felt
      c.fillRect(0, 0, PHOTO.w, PHOTO.h)
      c.drawImage(photo, 0, 0, PHOTO.w, PHOTO.h)
    })
  } else {
    // 文字版：一张五行的信笺，上面贴着封面画，大字写在格线上
    mount(c, PHOTO.x, PHOTO.y, PHOTO.w, PHOTO.h, 0, () => {
      c.fillStyle = CARD
      c.fillRect(0, 0, PHOTO.w, PHOTO.h)
      c.fillStyle = 'rgba(217,74,43,.16)'
      for (let i = 0; i < 5; i++) c.fillRect(56, 580 + i * 98, PHOTO.w - 112, 2.5)
      c.save()
      c.translate((PHOTO.w - 660) / 2, 52)
      c.beginPath(); c.roundRect(0, 0, 660, 412, 26); c.clip()
      cover(c, art, 660, 412)
      c.restore()
      const big = fit(step.text, PHOTO.w - 112, [[68, 4], [54, 5]]), top = Math.floor((5 - big.lines.length) / 2)
      big.lines.forEach((line, i) => { font(big.size, 800, true); text(line, PHOTO.w / 2, 558 + (top + i) * 98, INK, 'center') })
    })
  }
  if (last) drawSeal(c, RIGHT - 52, PHOTO.y + PHOTO.h + 92, 96, '终')

  // 谁走的、走了什么
  const under = PHOTO.y + PHOTO.h + 34, at = who ? LEFT + 122 : LEFT
  if (who) drawFace(c, who, face, LEFT, under + 6, 100)
  if (who && photo) { font(30, 700); text(clip(who.name, 460), at, under + 30, SOFT) }
  // 文字版的话已经写在信笺上了，这里只留名字
  const say = fit(photo ? step.text : who?.name ?? info.headline, RIGHT - at - (last ? 124 : 0), [[46, 1], [40, 2], [32, 3]])
  say.lines.forEach((line, i) => { font(say.size, 800, true); text(line, at, under + (photo && who ? 46 : 26) + say.size * (0.9 + i * 1.26), INK) })
  font(22, 600)
  text(`方桌 · 《${info.name}》 ${dayOf(info.at)}`, LEFT, PAGE_H - 26, FAINT)
  text(`${index + 1} / ${steps.length}`, RIGHT, PAGE_H - 26, FAINT, 'right')
  return jpeg(canvas).finally(() => { canvas.width = 0 })
}

// ---------------- 装订成长图 ----------------

export const SHEET_W = 1080, LIMIT = 2_000_000
const EDGE_W = 30, GAP = 22
export interface Spot { x: number; y: number; w: number; h: number }
/** 封面占满一行，后面两页一行；落单的最后一页也占满一行，当压轴 */
export function layPages(count: number, cover = true): { spots: Spot[]; height: number } {
  const full = SHEET_W - EDGE_W * 2, half = (full - GAP) / 2, tall = (w: number) => Math.round((w * PAGE_H) / PAGE_W), spots: Spot[] = []
  let y = EDGE_W
  for (let i = 0; i < count;) {
    const pair = !(cover && i === 0) && i + 1 < count, w = pair ? half : full
    for (let k = 0; k <= Number(pair); k++) spots.push({ x: EDGE_W + k * (half + GAP), y, w, h: tall(w) })
    y += tall(w) + GAP
    i += pair ? 2 : 1
  }
  return { spots, height: y - GAP + EDGE_W }
}
async function bindOnce(pages: Blob[], cover: boolean, quality: number[]): Promise<Blob[]> {
  const { spots, height } = layPages(pages.length, cover), { canvas, c } = sheetOf(SHEET_W, height)
  c.fillStyle = '#e4d8c0'
  c.fillRect(0, 0, SHEET_W, height)
  c.imageSmoothingQuality = 'high'
  for (const [i, blob] of pages.entries()) {
    const url = URL.createObjectURL(blob), img = await load(url, 10_000), { x, y, w, h } = spots[i]!
    if (!img) { URL.revokeObjectURL(url); throw new Error('有一页没有拼进去，再试一次') }
    c.shadowColor = 'rgba(38,28,16,.3)'
    c.shadowBlur = 14
    c.shadowOffsetY = 5
    c.drawImage(img, x, y, w, h)
    c.shadowColor = 'transparent'
    URL.revokeObjectURL(url)
  }
  for (const q of quality) { const out = await jpeg(canvas, q); if (out.size <= LIMIT) return [out] }
  // 压到最低还是太大：从中间拆成两张。封面跟着前一张，后一张从双数页开始，排法不变
  if (pages.length < 4) return [await jpeg(canvas, quality.at(-1))]
  const half = 1 + 2 * Math.round((pages.length - 1) / 4)
  return [...await bindOnce(pages.slice(0, half), cover, quality), ...await bindOnce(pages.slice(half), false, quality)]
}
/** 每张控制在 2MB 左右，正常一张放得下 */
export async function bindBook(pages: Blob[], name: string): Promise<File[]> {
  const sheets = await bindOnce(pages, true, [0.88, 0.8, 0.7])
  return sheets.map((blob, i) => new File([blob], `方桌翻页书-${name}${sheets.length > 1 ? `-${i + 1}` : ''}.jpg`, { type: 'image/jpeg' }))
}

/** 手机上叫出系统分享（里面有存图），微信里摊开给人长按，其他地方直接下载。返回 false 是自己点了取消 */
export async function saveSheet(file: File, title: string): Promise<boolean> {
  if (inWeChat) return holdToSave(file, file.name)
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return true } catch (e) { if ((e as Error).name === 'AbortError') return false }
  }
  const url = URL.createObjectURL(file), a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return true
}
