/** 像素画：画布即颜色下标数组，-1 表示透明。照片转换按人眼感受加权找最近色，支持 4×4 有序抖动。 */
export type PaletteId = 'famicom' | 'pocket' | 'candy'
export const PALETTES: Record<PaletteId, { name: string; colors: string[] }> = {
  famicom: { name: '红白机', colors: ['#000000', '#fcfcfc', '#bcbcbc', '#7c7c7c', '#a81000', '#f83800', '#f87858', '#fca044', '#f8b800', '#f8d878', '#503000', '#ac7c00', '#f0d0b0', '#fce0a8', '#005800', '#00a800', '#58d854', '#b8f818', '#0058f8', '#3cbcfc', '#a4e4fc', '#0000bc', '#6844fc', '#d800cc', '#f878f8', '#f8a4c0'] },
  pocket: { name: '掌机绿', colors: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'] },
  candy: { name: '马卡龙', colors: ['#2b2d42', '#ffffff', '#ffd6e0', '#ff9bb3', '#e4577a', '#ffe8a3', '#ffc857', '#f29e4c', '#c1f0d0', '#6fcf97', '#2f8f6b', '#bde0fe', '#6fa8ff', '#4361c9', '#d9c6ff', '#9b72cf', '#f3d5b5', '#c08a5b', '#7a4e2d', '#9aa0b4'] },
}
export const SIZES = [16, 32] as const

export const blank = (size: number): Int16Array => new Int16Array(size * size).fill(-1)
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]

/** 油漆桶：四连通 */
export function flood(cells: Int16Array, size: number, at: number, color: number): Int16Array {
  const from = cells[at]!
  if (from === color) return cells
  const next = cells.slice(), queue = [at]
  next[at] = color
  while (queue.length) {
    const i = queue.pop()!, x = i % size
    for (const j of [x > 0 ? i - 1 : -1, x < size - 1 ? i + 1 : -1, i - size, i + size]) if (j >= 0 && j < next.length && next[j] === from) { next[j] = color; queue.push(j) }
  }
  return next
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
export interface PhotoOptions { size: number; colors: string[]; dither: boolean; zoom: number; contrast: number }
export function pixelate(image: ImageBitmap, o: PhotoOptions): Int16Array {
  const { size } = o
  const side = Math.min(image.width, image.height) / o.zoom
  const sx = (image.width - side) / 2, sy = Math.max(0, (image.height - side) / 2 - (image.height > image.width ? side * 0.12 : 0))
  // 先降到 4 倍再逐格平均，比直接缩到目标尺寸更干净
  const big = size * 4
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = big
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, sx, sy, side, side, 0, 0, big, big)
  const data = ctx.getImageData(0, 0, big, big).data
  const palette = o.colors.map(rgb)
  const out = blank(size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0
    for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) { const i = ((y * 4 + dy) * big + x * 4 + dx) * 4, w = data[i + 3]! / 255; r += data[i]! * w; g += data[i + 1]! * w; b += data[i + 2]! * w; a += w }
    if (a < 8) continue
    const shift = o.dither ? (BAYER[(y % 4) * 4 + (x % 4)]! / 16 - 0.47) * 44 : 0
    const adjust = (v: number) => Math.min(255, Math.max(0, (v / a - 128) * o.contrast + 128 + shift))
    const c = [adjust(r), adjust(g), adjust(b)] as const
    let best = 0, distance = Infinity
    palette.forEach((p, i) => {
      // 加权欧氏距离（redmean），接近人眼对颜色差异的感受
      const m = (p[0] + c[0]) / 2, dr = p[0] - c[0], dg = p[1] - c[1], db = p[2] - c[2]
      const d = (2 + m / 256) * dr * dr + 4 * dg * dg + (2 + (255 - m) / 256) * db * db
      if (d < distance) { distance = d; best = i }
    })
    out[y * size + x] = best
  }
  return out
}

/** 按整数倍放大导出，边缘不模糊；background 为空时保留透明。 */
export function render(cells: Int16Array, size: number, colors: string[], target = 512, background = ''): HTMLCanvasElement {
  const scale = Math.max(1, Math.floor(target / size))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size * scale
  const ctx = canvas.getContext('2d')!
  if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, canvas.width, canvas.height) }
  cells.forEach((c, i) => { if (c < 0) return; ctx.fillStyle = colors[c] ?? '#000'; ctx.fillRect((i % size) * scale, Math.floor(i / size) * scale, scale, scale) })
  return canvas
}
export const toBlob = (canvas: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('导出失败'))), 'image/png'))
