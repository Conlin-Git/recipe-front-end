/** 把八音盒纸带画成一张能分享的图：长长一条折成几行，盖上朱砂方印。 */
import { holdToSave } from '../design-system/wechat'
import type { Tape } from './keepsakes'
import { drawSeal, paperGround } from './paper'
import { inkOf, PITCHES, punch } from './tape'

const W = 720, PAD = 44, ROW = 122, GAP = 26, TOP = 190

export function paintTape(c: CanvasRenderingContext2D, tape: Tape, name: string, height: number, rows: number) {
  const { holes, total } = punch(tape), wide = W - PAD * 2, slice = total / rows
  const font = (size: number, weight: number, serif = false) => { c.font = `${weight} ${size}px ${serif ? '"Songti SC", "Noto Serif SC", serif' : '-apple-system, "PingFang SC", "Microsoft YaHei", sans-serif'}` }
  paperGround(c, W, height)
  c.textBaseline = 'alphabetic'
  c.textAlign = 'left'
  c.fillStyle = '#211b16'
  font(42, 800, true)
  c.fillText(`《${name}》一局一曲`, PAD - 12, 92)
  const day = new Date(tape.at)
  c.fillStyle = '#d94a2b'
  font(24, 600, true)
  c.fillText(`${day.getFullYear()}.${day.getMonth() + 1}.${day.getDate()}`, PAD, 134)
  const line = (row: number, top: number) => top + ROW - 15 - row * ((ROW - 28) / (PITCHES.length - 1))
  for (let r = 0; r < rows; r++) {
    const top = TOP + r * (ROW + GAP)
    c.fillStyle = '#d6cab4'
    c.beginPath(); c.roundRect(PAD, top + 4, wide, ROW, 6); c.fill()
    c.fillStyle = '#fffdf7'
    c.strokeStyle = '#211b16'
    c.lineWidth = 2
    c.beginPath(); c.roundRect(PAD, top, wide, ROW, 6); c.fill(); c.stroke()
    c.strokeStyle = 'rgba(33,27,22,.1)'
    c.lineWidth = 1
    for (let p = 0; p < PITCHES.length; p++) { c.beginPath(); c.moveTo(PAD + 6, line(p, top)); c.lineTo(W - PAD - 6, line(p, top)); c.stroke() }
  }
  c.strokeStyle = '#211b16'
  c.lineWidth = 1.4
  for (const h of holes) {
    const r = Math.min(rows - 1, Math.floor(h.at / slice)), x = PAD + 10 + ((h.at - r * slice) / slice) * (wide - 20)
    c.fillStyle = inkOf(h.seat)
    for (const p of h.rows) { c.beginPath(); c.arc(x, line(p, TOP + r * (ROW + GAP)), h.key ? 6.4 : 4.8, 0, Math.PI * 2); c.fill(); c.stroke() }
  }
  // 图例：谁是什么颜色。放不下就换行，最多两行
  let x = PAD, at = height - 92
  font(22, 600)
  tape.names.forEach((who, seat) => {
    if (!tape.notes.some(([s]) => s === seat)) return
    const text = who.length > 8 ? `${who.slice(0, 7)}…` : who, w = c.measureText(text).width + 44
    if (x + w > W - 190) { if (at > height - 70) return; x = PAD; at += 34 }
    c.fillStyle = inkOf(seat)
    c.beginPath(); c.arc(x + 9, at - 8, 8, 0, Math.PI * 2); c.fill(); c.stroke()
    c.fillStyle = '#211b16'
    c.fillText(text, x + 25, at)
    x += w
  })
  c.fillStyle = '#7a6d5e'
  font(19, 600)
  c.fillText(`方桌 · ${tape.notes.length} 步 · ${Math.round(total)} 秒${tape.notes.some(([, , key]) => key) ? ' · 三孔并排是关键一步' : ''}`, PAD, height - 24)
  drawSeal(c, W - 100, height - 86, 84)
}

async function tapeFile(tape: Tape, name: string) {
  // 步子少的局折两行，多的折五行，每行疏密差不多
  const rows = Math.min(5, Math.max(2, Math.ceil(tape.notes.length / 36))), height = TOP + rows * (ROW + GAP) + 130
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = height
  paintTape(canvas.getContext('2d')!, tape, name, height, rows)
  const blob = await new Promise<Blob>((ok, bad) => canvas.toBlob((b) => (b ? ok(b) : bad(new Error('图片没有做出来，再试一次'))), 'image/png'))
  return new File([blob], `方桌纸带-${name}.png`, { type: 'image/png' })
}
/** 手机上叫出系统分享，其他地方直接下载 */
export async function shareTape(tape: Tape, name: string) {
  const file = await tapeFile(tape, name)
  if (await holdToSave(file, file.name)) return
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    // 自己点了取消就算了；系统不让分享（做图太久、手势过期）再退回下载
    try { return await navigator.share({ files: [file], title: `《${name}》一局一曲` }) } catch (e) { if ((e as Error).name === 'AbortError') return }
  }
  const url = URL.createObjectURL(file), a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
