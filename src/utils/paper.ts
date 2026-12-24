/** 画布上的手账底子：海报、战绩卡共用的暖宣纸、日漫网点和朱砂方印。 */

/** 暖宣纸 + 淡网点，右下角网点渐浓 */
export function paperGround(c: CanvasRenderingContext2D, w: number, h: number, base = '#f5efe4') {
  c.fillStyle = base
  c.fillRect(0, 0, w, h)
  const wash = (x: number, y: number, r: number, color: string) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, 'rgba(245,239,228,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h) }
  wash(w * 0.9, 0, w * 0.7, 'rgba(230,100,135,.12)')
  wash(0, h, w * 0.8, 'rgba(196,130,26,.12)')
  const step = w / 54
  for (let y = step / 2; y < h; y += step) for (let x = step / 2; x < w; x += step) {
    const near = Math.max(0, (x / w + y / h - 1.35) / 0.65)
    c.fillStyle = `rgba(38,30,22,${(0.045 + near * 0.12).toFixed(3)})`
    c.beginPath()
    c.arc(x, y, w / 760 * (1.2 + near * 2), 0, Math.PI * 2)
    c.fill()
  }
}
/** 朱砂方印，中心在 (x, y)，微微歪着 */
export function drawSeal(c: CanvasRenderingContext2D, x: number, y: number, size: number, word = '方') {
  c.save()
  c.translate(x, y)
  c.rotate(-0.07)
  c.fillStyle = '#a63218'
  c.beginPath(); c.roundRect(-size / 2, -size / 2 + size * 0.08, size, size, size * 0.27); c.fill()
  c.fillStyle = '#d94a2b'
  c.beginPath(); c.roundRect(-size / 2, -size / 2, size, size, size * 0.27); c.fill()
  c.fillStyle = '#fffdf7'
  c.font = `700 ${size * 0.56}px "Songti SC", "Noto Serif SC", Georgia, serif`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(word, 0, size * 0.03)
  c.restore()
  c.textBaseline = 'alphabetic'
}
