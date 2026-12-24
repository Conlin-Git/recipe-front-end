/**
 * 季节纹理：启动和切季时在离屏画布上画一次卡片内角，写进 CSS 变量，之后全站卡片直接当背景图用，不再有运行开销。
 * 随机数带固定种子，每次打开看到的雪花、花瓣都在同一个位置。
 */
import type { Season } from './season'

type Corner = 'tr' | 'bl'
const W = 220, H = 140, DPR = 2
const cache = new Map<string, { tr: string; bl: string }>()

function seeded(seed: number) {
  let x = seed >>> 0
  return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296 }
}
function glow(g: CanvasRenderingContext2D, x: number, y: number, r0: number, r: number, inner: string, outer: string) {
  const wash = g.createRadialGradient(x, y, r0, x, y, r)
  wash.addColorStop(0, inner)
  wash.addColorStop(1, outer)
  g.fillStyle = wash
}
/** 从卡片内角往里撒点：角度落在卡片内侧的四分之一圆里 */
const inward = (corner: Corner, rand: () => number, from: number, span: number) => (corner === 'tr' ? Math.PI * from : -Math.PI * (1 - from)) + rand() * Math.PI * span

/** 冬：柔白雪雾 + 三枚手绘六角雪花，对角透一抹暖炉的橘光 */
function winter(g: CanvasRenderingContext2D, corner: Corner, dark: boolean) {
  const rand = seeded(corner === 'tr' ? 202612 : 202699), ox = corner === 'tr' ? W : 0, oy = corner === 'tr' ? 0 : H
  if (corner === 'tr') glow(g, ox, oy, 4, 130, dark ? 'rgba(195,226,255,.16)' : 'rgba(180,214,245,.22)', 'rgba(180,214,245,0)')
  else glow(g, ox, oy, 4, 130, dark ? 'rgba(239,132,70,.14)' : 'rgba(245,186,110,.16)', 'rgba(245,186,110,0)')
  g.fillRect(0, 0, W, H)
  const flake = (cx: number, cy: number, r: number, a: number) => {
    g.save()
    g.translate(cx, cy)
    g.rotate(rand() * Math.PI)
    g.strokeStyle = dark ? `rgba(220,240,255,${a})` : `rgba(120,165,208,${a})`
    g.lineWidth = 1.1
    g.lineCap = 'round'
    for (let k = 0; k < 6; k++) {
      g.rotate(Math.PI / 3)
      g.beginPath()
      g.moveTo(0, 0); g.lineTo(0, -r)
      g.moveTo(0, -r * 0.58); g.lineTo(-r * 0.28, -r * 0.8)
      g.moveTo(0, -r * 0.58); g.lineTo(r * 0.28, -r * 0.8)
      g.stroke()
    }
    g.restore()
  }
  if (corner === 'tr') { flake(W - 26, 24, 13, 0.34); flake(W - 56, 16, 7.5, 0.24); flake(W - 18, 54, 8, 0.22) } else flake(24, H - 22, 10, 0.22)
  for (let i = 0; i < 28; i++) {
    const d = 10 + rand() * 95, a = inward(corner, rand, 0.52, 0.46)
    g.fillStyle = dark ? `rgba(235,245,255,${0.12 + rand() * 0.28})` : `rgba(145,185,222,${0.14 + rand() * 0.25})`
    g.beginPath()
    g.arc(ox + Math.cos(a) * d, oy + Math.sin(a) * d * 0.8, 0.9 + rand() * 1.6, 0, Math.PI * 2)
    g.fill()
  }
}

function others(g: CanvasRenderingContext2D, season: Exclude<Season, 'winter'>, corner: Corner, dark: boolean) {
  const rand = seeded((corner === 'tr' ? 11 : 77) + season.charCodeAt(0) * 13), ox = corner === 'tr' ? W : 0, oy = corner === 'tr' ? 0 : H
  if (season === 'spring') {
    // 水彩樱雾与落下的花瓣
    glow(g, ox, oy, 6, 130, dark ? 'rgba(245,130,162,.20)' : 'rgba(255,175,200,.28)', 'rgba(255,180,205,0)')
    g.fillRect(0, 0, W, H)
    for (let i = 0; i < 16; i++) {
      const d = rand() ** 1.3 * 105, a = inward(corner, rand, 0.52, 0.46)
      g.save()
      g.translate(ox + Math.cos(a) * d * 1.1, oy + Math.sin(a) * d * 0.82)
      g.rotate(rand() * Math.PI * 2)
      g.fillStyle = `rgba(255,178,202,${0.22 + rand() * 0.42})`
      g.beginPath()
      g.ellipse(0, 0, 5 + rand() * 4, 2.5 + rand() * 2, 0, 0, Math.PI * 2)
      g.fill()
      g.restore()
    }
  } else if (season === 'summer') {
    // 玻璃上的凝露：底部暗弧、内部焦散、左上高光
    glow(g, ox, oy, 6, 125, dark ? 'rgba(110,190,235,.16)' : 'rgba(130,205,245,.20)', 'rgba(130,205,245,0)')
    g.fillRect(0, 0, W, H)
    for (let i = 0; i < 15; i++) {
      const d = 14 + rand() ** 1.25 * 95, a = inward(corner, rand, 0.54, 0.44), x = ox + Math.cos(a) * d * 1.15, y = oy + Math.sin(a) * d * 0.82, r = 2 + rand() * 5.2
      g.fillStyle = 'rgba(20,60,95,.13)'
      g.beginPath()
      g.ellipse(x + r * 0.2, y + r * 0.35, r, r * 0.85, 0, 0, Math.PI * 2)
      g.fill()
      const drop = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r)
      drop.addColorStop(0, 'rgba(255,255,255,.82)')
      drop.addColorStop(0.55, 'rgba(160,220,250,.22)')
      drop.addColorStop(1, 'rgba(45,130,185,.34)')
      g.fillStyle = drop
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
    }
  } else {
    // 午后透过银杏叶洒下来的光斑
    for (let i = 0; i < 12; i++) {
      const d = rand() ** 1.2 * 115, a = inward(corner, rand, 0.52, 0.46), x = ox + Math.cos(a) * d * 1.15, y = oy + Math.sin(a) * d * 0.85, r = 10 + rand() * 18
      glow(g, x, y, 1, r, dark ? 'rgba(235,172,68,.20)' : 'rgba(235,168,52,.22)', 'rgba(235,168,52,0)')
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
    }
  }
}

function draw(season: Season, corner: Corner, dark: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = W * DPR
  canvas.height = H * DPR
  const g = canvas.getContext('2d')
  if (!g) return 'none'
  g.scale(DPR, DPR)
  if (season === 'winter') winter(g, corner, dark); else others(g, season, corner, dark)
  return `url(${canvas.toDataURL('image/png')})`
}

let wanted = ''
export function paintSeason(season: Season | null, dark: boolean) {
  const root = document.documentElement, key = season ? `${season}-${dark}` : ''
  wanted = key
  if (!season) { root.style.removeProperty('--season-tex-tr'); root.style.removeProperty('--season-tex-bl'); return }
  const apply = () => {
    if (wanted !== key) return
    let tex = cache.get(key)
    if (!tex) cache.set(key, (tex = { tr: draw(season, 'tr', dark), bl: draw(season, 'bl', dark) }))
    root.style.setProperty('--season-tex-tr', tex.tr)
    root.style.setProperty('--season-tex-bl', tex.bl)
  }
  // 画过的直接换上；第一次画让出首屏，不和首次渲染抢时间
  if (cache.has(key) || document.readyState === 'complete') apply(); else requestAnimationFrame(() => setTimeout(apply))
}

const LAND: Record<Season, [string, string, string]> = {
  winter: ['#ffffff', '#eaf3fc', '#c7dcf2'], summer: ['#fae3a7', '#ecc474', '#d4a352'],
  spring: ['#a8e0b8', '#75c48f', '#4ea36d'], autumn: ['#f0be6a', '#d98842', '#b56328'],
}
/** 输入框顶边的地形：冬是蓬松积雪，夏是沙滩，春是草坡，秋是落叶坡。高低由三层正弦叠出来，两头收平 */
export function drawLand(canvas: HTMLCanvasElement, season: Season) {
  const w = canvas.clientWidth, h = canvas.clientHeight, g = canvas.getContext('2d')
  if (!w || !h || !g) return
  canvas.width = w * DPR
  canvas.height = h * DPR
  g.scale(DPR, DPR)
  const points: Array<[number, number]> = []
  for (let x = 0; x <= w; x += 4) {
    const edge = Math.sin((x / w) * Math.PI), n = Math.sin(x * 0.032) * 2 + Math.sin(x * 0.085 + 1.4) * 1.2 + Math.sin(x * 0.19 + 0.7) * 0.6
    points.push([x, h - Math.max(0, ((season === 'winter' ? 7.6 : 5.4) + n) * Math.max(0, edge) ** 0.35)])
  }
  const fill = g.createLinearGradient(0, 2, 0, h), [top, mid, low] = LAND[season]
  fill.addColorStop(0, top)
  fill.addColorStop(0.68, mid)
  fill.addColorStop(1, low)
  g.fillStyle = fill
  g.beginPath()
  g.moveTo(0, h)
  for (const [x, y] of points) g.lineTo(x, y)
  g.lineTo(w, h)
  g.closePath()
  g.fill()
  g.strokeStyle = season === 'winter' ? 'rgba(255,255,255,.92)' : 'rgba(255,255,255,.45)'
  g.lineWidth = 1.1
  g.beginPath()
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y + 0.6) : g.moveTo(x, y + 0.6)))
  g.stroke()
}
