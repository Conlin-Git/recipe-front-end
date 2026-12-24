/**
 * 越玩越旧的桌子：按局数往桌面上添旧痕。同一个账号在哪台设备上都长一样，局数变多时旧的痕迹留在原处，只往上加。
 * 只负责算和画，什么时候画由 AgedTable.vue 决定。
 */
import { rngFrom } from '../../games/core/rng'

/** 到这个局数就不再变旧 */
export const FULL = 300
/** 第一百局刻一行字 */
export const HUNDRED = 100
/** 四大空间正文的最大宽度，两侧剩下的就是看得见的桌面 */
const COLUMN = 1020

export type Kind = 'ring' | 'pencil' | 'dent'
/** margin 是落在两侧留白里的位置，u、v 是落在整张桌面上的位置，都是 0–1；窄屏没有留白时只用后者 */
export interface Mark { kind: Kind; aside: boolean; margin: number; u: number; v: number; size: number; turn: number; tone: number; shape: number }

/** 每多少局添一处 */
const EVERY: Record<Kind, number> = { ring: 26, pencil: 11, dent: 19 }
/** 第一处在第几局出现 */
const FIRST: Record<Kind, number> = { ring: 6, pencil: 1, dent: 12 }
const SALT: Record<Kind, number> = { ring: 77, pencil: 303, dent: 911 }
export const countOf = (kind: Kind, plays: number) => (plays < FIRST[kind] ? 0 : 1 + Math.floor((Math.min(FULL, plays) - FIRST[kind]) / EVERY[kind]))

export function marksOf(account: number, plays: number): Mark[] {
  return (['ring', 'dent', 'pencil'] as const).flatMap((kind) => Array.from({ length: countOf(kind, plays) }, (_, i) => {
    // 每处痕迹各有各的种子：前面的不会因为后面多了几处而挪位置
    const r = rngFrom(Math.imul(account, 0x9e3779b1) ^ Math.imul(SALT[kind] + i, 0x85ebca6b))
    return { kind, aside: r() < 0.72, margin: r(), u: r(), v: r(), size: r(), turn: r() * Math.PI * 2, tone: r(), shape: r() }
  }))
}

/** 每种痕迹最深到多少不透明度。正文有几行字直接写在桌面上，再深就会影响看字，测试按这里的上限核对对比度 */
export const INKS = {
  light: { ring: '122,72,30', ringMax: 0.14, pencil: '58,50,42', pencilMax: 0.2, dent: '96,62,30', dentMax: 0.2, glint: 'rgba(255,253,247,.65)', wood: '150,96,44', woodMax: 0.075, words: 'rgba(66,54,44,.5)' },
  dark: { ring: '206,150,92', ringMax: 0.1, pencil: '255,236,210', pencilMax: 0.11, dent: '0,0,0', dentMax: 0.42, glint: 'rgba(255,236,210,.07)', wood: '206,140,76', woodMax: 0.05, words: 'rgba(240,226,204,.36)' },
} as const

type Pen = CanvasRenderingContext2D
export function paintAged(g: Pen, w: number, h: number, account: number, plays: number, dark: boolean) {
  const ink = INKS[dark ? 'dark' : 'light'], age = Math.min(1, plays / FULL)
  const side = w - COLUMN >= 120 ? (w - COLUMN) / 2 : 0
  const at = (m: Mark): [number, number] => {
    if (!side || !m.aside) return [m.u * w, m.v * h]
    const x = m.margin * side * 2
    return [x < side ? x : w - side * 2 + x, m.v * h]
  }

  // 正文最底下一条常有直接写在桌面上的小字（备案号、手账刊入口），落在那里的痕迹画淡
  const low = h - (w < 768 ? 62 : 0) - 84
  // 窄屏没有两侧留白，痕迹都挤在正文的缝里，整体也淡一档
  const soft = (x: number, y: number) => (y > low && x > side && x < w - side ? 0.25 : side ? 1 : 0.8)

  // 木色润度：四周先被手摸得发亮，越往里越淡
  const sheen = g.createRadialGradient(w / 2, h * 0.42, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.56)
  sheen.addColorStop(0, `rgba(${ink.wood},0)`)
  sheen.addColorStop(1, `rgba(${ink.wood},${(ink.woodMax * (0.25 + age * 0.75)).toFixed(3)})`)
  g.fillStyle = sheen
  g.fillRect(0, 0, w, h)
  const grain = rngFrom(Math.imul(account, 0x9e3779b1) ^ 11)
  for (let i = 0, n = Math.round(6 + age * 16); i < n; i++) {
    const y = grain() * h, bend = 2 + grain() * 5, phase = grain() * 6, deep = grain()
    g.strokeStyle = `rgba(${ink.wood},${(ink.woodMax * (0.35 + deep * 0.65) * (y > low ? 0.4 : 1)).toFixed(3)})`
    g.lineWidth = 0.6 + deep * 1.3
    g.beginPath()
    for (let x = 0; x < w + 14; x += 14) g.lineTo(x, y + Math.sin(x / 110 + phase) * bend)
    g.stroke()
  }

  g.lineCap = 'round'
  for (const m of marksOf(account, plays)) {
    const [x, y] = at(m), deep = (0.6 + m.tone * 0.4) * soft(x, y)
    if (m.kind === 'ring') {
      // 茶渍：杯底压出来的一圈，总有一段没印上
      const r = 19 + m.size * 13
      for (let j = 0; j < 3; j++) {
        g.strokeStyle = `rgba(${ink.ring},${((ink.ringMax * deep) / (j + 1)).toFixed(3)})`
        g.lineWidth = 3.2 - j
        g.beginPath()
        g.ellipse(x + j * 0.7, y + j * 0.5, r + j, r * 0.97 + j, 0, m.turn + j * 0.3, m.turn + 4.3 + m.shape * 1.8)
        g.stroke()
      }
    } else if (m.kind === 'dent') {
      // 磕痕：一道小月牙，边上反一点光
      const r = 3 + m.size * 5
      for (const [color, off] of [[ink.glint, 1.1], [`rgba(${ink.dent},${(ink.dentMax * deep).toFixed(3)})`, 0]] as const) {
        g.strokeStyle = color
        g.lineWidth = 1.5
        g.beginPath()
        g.arc(x + off, y + off, r, m.turn, m.turn + 1.4 + m.shape)
        g.stroke()
      }
    } else {
      g.strokeStyle = `rgba(${ink.pencil},${(ink.pencilMax * deep).toFixed(3)})`
      g.lineWidth = 1.2
      g.save()
      g.translate(x, y)
      g.rotate((m.turn % 0.7) - 0.35)
      g.beginPath()
      const l = 9 + m.size * 13
      if (m.shape < 0.3) {
        // 记分的“正”字，写到第几笔算几笔
        const strokes: Array<[number, number, number, number]> = [[-6, -7, 6, -7], [0, -7, 0, 7], [0, 0, 5, 0], [-4, -1, -4, 7], [-8, 7, 8, 7]]
        for (const [a, b, c, d] of strokes.slice(0, 2 + Math.floor(m.size * 4))) { g.moveTo(a, b); g.lineTo(c, d) }
      } else if (m.shape < 0.5) { g.moveTo(-5, -5); g.lineTo(5, 5); g.moveTo(5, -5); g.lineTo(-5, 5) } else { g.moveTo(-l, 0); g.quadraticCurveTo(0, m.tone * 7 - 3.5, l, m.size * 5 - 2.5) }
      g.stroke()
      g.restore()
    }
  }

  if (plays >= HUNDRED) {
    g.save()
    g.translate(side ? w - side / 2 : w * 0.73, h * (side ? 0.7 : 0.765))
    g.rotate(-0.1)
    g.fillStyle = g.strokeStyle = ink.words
    g.textAlign = 'center'
    g.font = `700 ${side ? 17 : 15}px "Kaiti SC", "STKaiti", "KaiTi", serif`
    const lines = side ? ['第一百局', '留念'] : ['第一百局 留念']
    lines.forEach((text, i) => g.fillText(text, 0, i * 23))
    const y = (lines.length - 1) * 23 + 9, half = side ? 30 : 52
    g.lineWidth = 1.4
    g.beginPath()
    g.moveTo(-half, y)
    g.quadraticCurveTo(0, y + 5, half, y - 2)
    g.stroke()
    g.restore()
  }
}
