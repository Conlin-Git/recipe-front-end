/** 亲友战绩海报：1080×1920 暖宣纸手账长图，直接用 Canvas 画，不引入截图库。 */
import type { FriendBoard, FriendStats } from '../api/rooms'
import { drawSeal, paperGround } from './paper'

export const POSTER_W = 1080, POSTER_H = 1920
const INK = '#211b16', SOFT = '#63584c', FAINT = '#988c7d', CARD = '#fffdf7', LINE = 'rgba(38,30,22,0.16)', EDGE = '#d6cab4', BRASS = '#c4821a'
const SEATS = ['#d94a2b', '#2d6699', '#2d7353', '#c4821a', '#e66487', '#8a5a7c']

/** 海报上要写的内容，与画图分开，方便核对 */
export function posterFacts(board: FriendBoard) {
  const top = <K extends 'streak' | 'mvp' | 'plays'>(key: K) => board.players.reduce<FriendStats | null>((best, p) => (p[key] > (best?.[key] ?? 0) ? p : best), null)
  const streak = top('streak'), mvp = top('mvp'), busy = top('plays')
  return {
    champion: board.players[0] ?? null,
    ranking: board.players.slice(0, 6),
    records: [...board.records].sort((a, b) => b.score - a.score).slice(0, 6),
    tiles: [
      { label: '参战亲友', value: `${board.players.length}`, unit: '人', who: board.players.length ? `最多一位打了 ${busy!.plays} 局` : '' },
      { label: '最长连胜', value: `${streak?.streak ?? 0}`, unit: '局', who: streak?.name ?? '虚位以待' },
      { label: 'MVP 最多', value: `${mvp?.mvp ?? 0}`, unit: '次', who: mvp?.name ?? '虚位以待' },
      { label: '最高胜率', value: `${board.players.length ? Math.max(...board.players.map((p) => p.rate)) : 0}`, unit: '%', who: board.players.length ? board.players.reduce((a, b) => (b.rate > a.rate ? b : a)).name : '虚位以待' },
    ],
  }
}
async function loadAvatar(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return null
  const img = new Image()
  img.crossOrigin = 'anonymous' // 头像若来自别的域名，不带跨域许可会让整张画布无法导出
  img.src = url
  // 头像取不到就画名字首字，不拖住整张海报
  return Promise.race([img.decode().then(() => img, () => null), new Promise<null>((r) => setTimeout(() => r(null), 3000))])
}

export async function drawGamePoster(board: FriendBoard, nameOf: (game: string) => string): Promise<Blob> {
  const facts = posterFacts(board)
  const avatars = new Map(await Promise.all(facts.ranking.map(async (p) => [p.user_id, await loadAvatar(p.avatar)] as const)))
  const canvas = document.createElement('canvas')
  canvas.width = POSTER_W; canvas.height = POSTER_H
  const c = canvas.getContext('2d')
  if (!c) throw new Error('浏览器内存不足，海报没有画出来')
  const font = (size: number, weight = 400) => { c.font = `${weight} ${size}px -apple-system, "SF Pro Text", "PingFang SC", "Microsoft YaHei", sans-serif` }
  const text = (s: string, x: number, y: number, color: string, align: CanvasTextAlign = 'left') => { c.fillStyle = color; c.textAlign = align; c.fillText(s, x, y) }
  const clip = (s: string, width: number) => {
    if (c.measureText(s).width <= width) return s
    let out = [...s]
    while (out.length && c.measureText(`${out.join('')}…`).width > width) out = out.slice(0, -1)
    return `${out.join('')}…`
  }
  const card = (x: number, y: number, w: number, h: number, fill: string | CanvasGradient = CARD) => {
    // 实体底座：同样的形状往下错 7px
    c.fillStyle = EDGE; c.beginPath(); c.roundRect(x, y + 7, w, h, 36); c.fill()
    c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, 36); c.fill(); c.strokeStyle = LINE; c.lineWidth = 3; c.stroke()
  }
  const face = (p: FriendStats, x: number, y: number, r: number, color: string) => {
    const img = avatars.get(p.user_id)
    c.save(); c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.closePath()
    c.fillStyle = color; c.fill(); c.clip()
    if (img) { const side = Math.min(img.naturalWidth, img.naturalHeight); c.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, x - r, y - r, r * 2, r * 2) } else { font(r * 0.95, 700); c.textBaseline = 'middle'; text([...p.name][0]?.toUpperCase() ?? '?', x, y + r * 0.05, '#fffdf7', 'center'); c.textBaseline = 'alphabetic' }
    c.restore()
  }

  paperGround(c, POSTER_W, POSTER_H)

  font(34, 600); text('方桌 · 亲友战绩', 72, 128, '#d94a2b')
  font(84, 800); text(board.label, 68, 226, INK)
  drawSeal(c, 936, 150, 118)

  // 冠军
  const hero = c.createLinearGradient(56, 280, 1024, 640)
  hero.addColorStop(0, '#fbe6bf'); hero.addColorStop(0.55, '#fff6e2'); hero.addColorStop(1, '#ffe3e0')
  card(56, 280, 968, 348, hero)
  const p = facts.champion
  if (p) {
    c.strokeStyle = BRASS; c.lineWidth = 8; c.beginPath(); c.arc(206, 432, 98, 0, Math.PI * 2); c.stroke()
    face(p, 206, 432, 90, SEATS[0]!)
    font(28, 700); text(board.period === 'month' ? '本月赢得最多' : '累计赢得最多', 350, 370, BRASS)
    font(62, 800); text(clip(p.name, 620), 348, 444, INK)
    font(30, 500); text(p.title ? clip(`${p.title.name}：${p.title.desc}`, 620) : '实力说明一切', 350, 498, SOFT)
    const stats = [[`${p.wins}`, '胜场'], [`${p.plays}`, '总局数'], [`${p.rate}%`, '胜率']] as const
    stats.forEach(([v, l], i) => { font(48, 800); text(v, 350 + i * 210, 572, INK); font(24); text(l, 350 + i * 210, 606, SOFT) })
  } else { font(48, 700); text('还没有联机战绩', 540, 440, INK, 'center'); font(30); text('约朋友开一局，这里就会热闹起来', 540, 500, SOFT, 'center') }

  // 四宫格
  facts.tiles.forEach((t, i) => {
    const x = 56 + (i % 4) * 246, w = 230
    card(x, 656, w, 206)
    font(26); text(t.label, x + 26, 706, SOFT)
    font(64, 800); text(t.value, x + 24, 784, INK)
    const shift = c.measureText(t.value).width
    font(26, 600); text(t.unit, x + 32 + shift, 784, SEATS[i + 1]!)
    font(22); text(clip(t.who, w - 48), x + 26, 830, FAINT)
  })

  // 排行
  const listTop = 890, row = 84
  card(56, listTop, 968, 86 + Math.max(1, facts.ranking.length) * row)
  font(30, 700); text('排行', 92, listTop + 60, INK)
  font(22); text('胜场 / 局数', 780, listTop + 58, FAINT, 'right'); text('胜率', 984, listTop + 58, FAINT, 'right')
  if (!facts.ranking.length) { font(26); text('虚位以待', 92, listTop + 130, SOFT) }
  facts.ranking.forEach((q, i) => {
    const y = listTop + 86 + i * row
    c.fillStyle = LINE; c.fillRect(92, y, 896, 2)
    font(30, 800); text(String(i + 1), 112, y + 54, i ? SOFT : BRASS, 'center')
    face(q, 180, y + 43, 27, SEATS[i % SEATS.length]!)
    font(30, 650); const name = clip(q.name, 270); text(name, 224, y + 54, INK)
    const at = 224 + c.measureText(name).width + 16
    if (q.title && at < 470) { font(22, 600); const label = clip(q.title.name, 640 - at - 30), w = c.measureText(label).width + 28; c.fillStyle = 'rgba(217,74,43,0.12)'; c.beginPath(); c.roundRect(at, y + 26, w, 36, 12); c.fill(); text(label, at + 14, y + 52, '#d94a2b') }
    font(28, 650); text(`${q.wins} / ${q.plays}`, 780, y + 54, INK, 'right')
    c.fillStyle = '#e7decb'; c.beginPath(); c.roundRect(806, y + 40, 100, 10, 5); c.fill()
    c.fillStyle = '#2d7353'; c.beginPath(); c.roundRect(806, y + 40, Math.max(q.rate ? 10 : 0, q.rate), 10, 5); c.fill()
    text(`${q.rate}%`, 984, y + 54, INK, 'right')
  })

  // 各游戏最高分
  const recTop = listTop + 86 + Math.max(1, facts.ranking.length) * row + 28
  const lines = Math.min(Math.ceil(facts.records.length / 2), Math.floor((POSTER_H - 120 - recTop - 96) / 92))
  if (lines > 0) {
    card(56, recTop, 968, 92 + lines * 92)
    font(30, 700); text('最高分', 92, recTop + 60, INK)
    facts.records.slice(0, lines * 2).forEach((r, i) => {
      const x = 92 + (i % 2) * 460, y = recTop + 92 + Math.floor(i / 2) * 92
      font(26, 650); text(clip(nameOf(r.game), 210), x, y + 32, INK)
      font(22); text(clip(r.name, 210), x, y + 64, FAINT)
      font(38, 800); text(r.score.toLocaleString('en-US'), x + 424, y + 48, SEATS[(i + 1) % SEATS.length]!, 'right')
    })
  }
  font(24); text('联机对局自动记录 · 三人及以上独自夺冠记一次 MVP', 540, POSTER_H - 56, FAINT, 'center')
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('图片生成失败，请重试'))), 'image/png'))
}
