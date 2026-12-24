/** 剪报：把一页手账排成一张小纸，剪刀沿着四周的虚线走一圈，剪下来的边是毛的，再用和纸胶带贴到暖宣纸上存成图。 */
import { rngFrom } from '../games/core/rng'
import { drawSeal, paperGround } from './paper'

export interface Clipping { kicker: string; title: string; lines: string[]; /** 同源或允许跨域的图片才画得进去，取不到就不放 */ photo?: string; foot: string }
/** 纸宽、四周留给剪刀的边 */
export const PAPER = 600, MARGIN = 26, SNIP = 24
/** 正文最多几行，再长手机上就剪不动了 */
const MOST = 28
type Point = [x: number, y: number]

// ---------------- 剪刀走的路 ----------------
/** 从左上角顺时针走一圈 */
export function track(w: number, h: number) {
  const long = 2 * (w + h), wrap = (d: number) => Math.min(long, Math.max(0, d))
  const at = (d: number): { x: number; y: number; angle: number } => {
    const t = wrap(d)
    if (t <= w) return { x: t, y: 0, angle: 0 }
    if (t <= w + h) return { x: w, y: t - w, angle: 90 }
    if (t <= 2 * w + h) return { x: w - (t - w - h), y: h, angle: 180 }
    return { x: 0, y: h - (t - 2 * w - h), angle: 270 }
  }
  return {
    long, at,
    /** 手拖到哪儿，剪刀就跟到最近的那一点；只能往前剪，一次最多跟 reach 这么远，手离开纸边太远就不跟 */
    follow(from: number, x: number, y: number, reach = 90, near = 56) {
      let best = from, gap = Infinity
      for (let d = from; d <= Math.min(long, from + reach); d += 2) { const p = at(d), g = Math.hypot(p.x - x, p.y - y); if (g < gap) { gap = g; best = d } }
      return gap > near ? from : best
    },
  }
}
/** 剪出来的毛边：沿着一圈每隔几像素往里外错一点，from 到 to 是已经剪过的一段 */
export function ragged(w: number, h: number, seed: number, from = 0, to = Infinity, gap = 5): Point[] {
  const random = rngFrom(seed), road = track(w, h), points: Point[] = []
  for (let d = 0, i = 0; d <= road.long; d += gap, i++) {
    const { x, y, angle } = road.at(d), out = (i % 2 ? 1 : -1) * (0.5 + random() * 1.5), a = ((angle - 90) * Math.PI) / 180
    if (d >= from && d <= to) points.push([x + Math.cos(a) * out, y + Math.sin(a) * out])
  }
  return points
}

// ---------------- 排版 ----------------
const SERIF = '"Songti SC", "Noto Serif SC", serif', SANS = '-apple-system, "PingFang SC", "Microsoft YaHei", sans-serif'
const HANG = new Set('，。、；：！？）」』》”’…,.;:!?)')
/** 中文按字折行，最多 max 行，放不下的以省略号收尾 */
export function wrapText(text: string, width: number, measure: (s: string) => number, max = 99): string[] {
  const out: string[] = []
  let line = ''
  for (const ch of text.replace(/\s+/g, ' ').trim()) {
    // 句号、逗号这些不落在行首：最多一个，挂在上一行外面
    if (measure(line + ch) <= width || (HANG.has(ch) && measure(line) <= width && line)) { line += ch; continue }
    if (out.length === max - 1) { while (line && measure(`${line}…`) > width) line = [...line].slice(0, -1).join(''); return [...out, `${line}…`] }
    out.push(line)
    line = ch.trim()
  }
  return line ? [...out, line] : out
}
async function picture(src?: string) {
  if (!src) return null
  const img = new Image()
  // 别的网站的图没允许跨域就画不了：不放，也不能把整张画布弄脏
  img.crossOrigin = 'anonymous'
  img.src = src
  return Promise.race([img.decode().then(() => img, () => null), new Promise<null>((r) => setTimeout(() => r(null), 6000))])
}
/** 排好的一张纸，四周各留 MARGIN 给剪刀 */
export async function layClipping(c: Clipping): Promise<HTMLCanvasElement> {
  const photo = await picture(c.photo), canvas = document.createElement('canvas'), g = canvas.getContext('2d')
  if (!g) throw new Error('剪报没有排出来，换个浏览器试试')
  const pad = MARGIN + 30, wide = PAPER - pad * 2
  g.font = `800 34px ${SERIF}`
  const title = wrapText(c.title, wide, (s) => g.measureText(s).width, 3)
  g.font = `400 20px ${SANS}`
  const all = c.lines.flatMap((l) => [...wrapText(l, wide, (s) => g.measureText(s).width, 5), ''])
  // 一张纸放不下的，说一声后面还有，不能让人以为到这儿就完了
  const body = all.length > MOST ? [...all.slice(0, MOST - 2), '……后面还有，去方桌看全文'] : all
  const shot = photo ? Math.round(Math.min(330, (wide * photo.naturalHeight) / photo.naturalWidth)) : 0
  const height = pad + 34 + title.length * 46 + (shot ? shot + 26 : 6) + body.reduce((n, l) => n + (l ? 32 : 12), 0) + 74 + MARGIN
  canvas.width = PAPER
  canvas.height = height
  g.fillStyle = '#fffaf0'
  g.fillRect(0, 0, PAPER, height)
  // 报纸的淡横纹
  g.strokeStyle = 'rgba(33,27,22,.045)'
  for (let y = 14; y < height; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(PAPER, y); g.stroke() }
  g.textBaseline = 'top'
  let y = pad
  g.fillStyle = '#c23c20'
  g.font = `800 17px ${SANS}`
  g.fillText(c.kicker, pad, y)
  g.fillRect(pad, y + 26, wide, 2.5)
  y += 44
  g.fillStyle = '#211b16'
  g.font = `800 34px ${SERIF}`
  for (const line of title) { g.fillText(line, pad, y); y += 46 }
  if (photo) {
    y += 4
    const k = Math.max(wide / photo.naturalWidth, shot / photo.naturalHeight), sw = wide / k, sh = shot / k
    g.drawImage(photo, (photo.naturalWidth - sw) / 2, (photo.naturalHeight - sh) / 2, sw, sh, pad, y, wide, shot)
    g.strokeStyle = 'rgba(33,27,22,.35)'
    g.lineWidth = 1.5
    g.strokeRect(pad, y, wide, shot)
    y += shot + 20
  }
  g.fillStyle = '#4d4236'
  g.font = `400 20px ${SANS}`
  for (const line of body) { if (line) g.fillText(line, pad, y); y += line ? 32 : 12 }
  g.fillStyle = '#8a7a66'
  g.font = `600 15px ${SANS}`
  g.fillText(c.foot, pad, height - MARGIN - 46)
  g.textBaseline = 'alphabetic'
  drawSeal(g, PAPER - pad - 20, height - MARGIN - 42, 40)
  return canvas
}
/** 剪好之后：沿毛边裁下来，压在暖宣纸上，四角贴两段胶带 */
export function pasteClipping(sheet: HTMLCanvasElement, seed: number): Promise<Blob> {
  const W = 760, w = sheet.width - MARGIN * 2, h = sheet.height - MARGIN * 2, H = h + 150, canvas = document.createElement('canvas'), g = canvas.getContext('2d')
  canvas.width = W
  canvas.height = H
  if (!g) return Promise.reject(new Error('图片生成失败，请重试'))
  paperGround(g, W, H)
  g.save()
  g.translate(W / 2, H / 2)
  g.rotate(-0.018)
  g.translate(-w / 2, -h / 2)
  const edge = new Path2D()
  for (const [x, y] of ragged(w, h, seed)) edge.lineTo(x, y)
  edge.closePath()
  g.shadowColor = 'rgba(38,28,16,.4)'
  g.shadowBlur = 26
  g.shadowOffsetY = 12
  g.fillStyle = '#fffaf0'
  g.fill(edge)
  g.shadowColor = 'transparent'
  g.save()
  g.clip(edge)
  g.drawImage(sheet, -MARGIN, -MARGIN)
  g.restore()
  g.strokeStyle = 'rgba(33,27,22,.16)'
  g.lineWidth = 1
  g.stroke(edge)
  for (const [x, y, turn, color] of [[8, 4, -0.62, 'rgba(217,74,43,.46)'], [w - 8, 4, 0.58, 'rgba(230,174,71,.52)']] as const) {
    g.save()
    g.translate(x, y)
    g.rotate(turn)
    g.fillStyle = color
    g.fillRect(-52, -14, 104, 28)
    g.fillStyle = 'rgba(255,253,247,.24)'
    for (let i = -48; i < 52; i += 13) g.fillRect(i, -14, 5, 28)
    g.restore()
  }
  g.restore()
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('图片生成失败，请重试'))), 'image/png'))
}
