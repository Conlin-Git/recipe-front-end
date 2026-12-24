/** 方桌的火漆印：信封上按开的和海报上盖着的是同一枚，形状和颜色只在这里写一份。坐标按 100×100。 */

export interface WaxLayer { d: string; fill?: string; stroke?: string; width?: number; opacity?: number; /** 往下错开多少，做出厚度 */ dy?: number }
/** 蜡油压开后不规则的边 */
const BLOB = 'M50 6C56.4 6.2 61.8 9.8 68 12.6C74.2 15.4 81 17.1 85.2 21.9C89.4 26.8 91.2 33.9 91.9 40.4C92.7 46.9 90.7 52.5 89.5 59C88.2 65.5 88.2 72.1 84.8 77.7C81.4 83.4 76 88.9 70 91.4C63.9 93.9 56.6 92.8 50 92C43.4 91.2 38.4 89.3 32.2 86.9C26 84.6 18.6 83.2 14.4 78.4C10.2 73.6 8.9 66.1 8.1 59.6C7.2 53 8.3 47.3 9.5 40.8C10.7 34.2 11.1 27.2 15 22.1C18.8 17 25.4 14.4 31.5 11.6C37.6 8.8 43.6 5.8 50 6Z'
/** 刻出来的「方」字：用线画，不靠字体，每台设备都一样 */
const WORD = 'M50 29.500 53 35M33 40.500H67.500M47.500 41C47 54 43.500 63.500 34.500 70M46.500 51H62C61.800 60 60.500 66.500 58.500 69 57 70.800 54 70.300 50.500 68'

export const WAX: WaxLayer[] = [
  { d: BLOB, fill: '#7d1f0f', stroke: '#211b16', width: 2.4, dy: 4 },
  { d: BLOB, fill: '#c8401f', stroke: '#211b16', width: 2.4 },
  { d: 'M17 38C19.500 27 29 17.500 42 14.500', stroke: '#f0987c', width: 3.4, opacity: 0.8 },
  { d: 'M50 20A30 30 0 1 0 50 80 30 30 0 1 0 50 20Z', fill: '#a93218', stroke: '#861f0d', width: 2.4 },
  { d: 'M24.500 67A30.600 30.600 0 0 0 75.500 67', stroke: '#e8795a', width: 1.7, opacity: 0.85 },
  { d: WORD, stroke: '#7d1f0f', width: 6, dy: 1.7 },
  { d: WORD, stroke: '#f8cdb8', width: 4.8 },
]

/** 在画布上盖一枚，中心在 (x, y)，微微歪着 */
export function drawWaxSeal(c: CanvasRenderingContext2D, x: number, y: number, size: number, tilt = -0.12) {
  c.save()
  c.translate(x, y)
  c.rotate(tilt)
  c.scale(size / 100, size / 100)
  c.translate(-50, -50)
  c.lineCap = c.lineJoin = 'round'
  for (const layer of WAX) {
    const path = new Path2D(layer.d)
    c.save()
    c.translate(0, layer.dy ?? 0)
    c.globalAlpha = layer.opacity ?? 1
    if (layer.fill) { c.fillStyle = layer.fill; c.fill(path) }
    if (layer.stroke) { c.strokeStyle = layer.stroke; c.lineWidth = layer.width ?? 1; c.stroke(path) }
    c.restore()
  }
  c.restore()
}
