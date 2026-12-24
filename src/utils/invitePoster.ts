/** 火漆邀请海报：1080×1440 的暖宣纸邀请函，直接用 Canvas 画。二维码长按能识别，图片能存能转发。 */
import { coverUrl, type ArtKind } from '../components/games/GameArt.vue'
import { assetUrl } from './gameAssets'
import { paperGround } from './paper'
import { qrMatrix } from './qr'
import { inviteLink, type Invite } from './share'
import { drawWaxSeal } from './waxSeal'

export const INVITE_W = 1080, INVITE_H = 1440
const INK = '#211b16', SOFT = '#63584c', FAINT = '#7a6e60', CARD = '#fffdf7', LINE = 'rgba(38,30,22,0.16)', EDGE = '#d6cab4', CINNABAR = '#d94a2b'

/** 房间最多开 6 小时，closesAt 减去它就是开桌时间；推出来不合理（比如服务端改了时长）就用现在 */
const ROOM_MAX_MS = 6 * 3600_000
export function openedAt(closesAt: number | undefined, now: number) {
  const at = (closesAt ?? 0) - ROOM_MAX_MS
  return at <= now && at > now - ROOM_MAX_MS ? at : now
}

/** 海报上要写的字，与画图分开，方便核对。这里拿不到、也不能出现房间密码 */
export function inviteFacts(invite: Invite, opened: number) {
  const d = new Date(opened), two = (n: number) => String(n).padStart(2, '0')
  return {
    host: `${invite.host} 邀你来玩`,
    game: `《${invite.game}》`,
    tagline: invite.tagline,
    code: invite.code,
    chips: [`${invite.seats} 人桌`, `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${two(d.getHours())}:${two(d.getMinutes())} 开桌`],
    locked: invite.locked ? '房间有密码，进来前找房主要' : '',
    scan: ['长按识别二维码', '直接入座，不用下载，也不用注册'],
    note: '桌子空了一阵会自己收起来，进不去就再开一桌',
    link: inviteLink(invite),
  }
}

async function loadCover(kind: string): Promise<HTMLImageElement | null> {
  const url = assetUrl(`covers/${kind}`) ?? coverUrl(kind as ArtKind)
  if (!url) return null
  const img = new Image()
  img.src = url
  // 封面取不到就空着邮票，不拖住整张海报
  return Promise.race([img.decode().then(() => img, () => null), new Promise<null>((r) => setTimeout(() => r(null), 4000))])
}

export async function drawInvitePoster(invite: Invite, opened: number): Promise<Blob> {
  const facts = inviteFacts(invite, opened), cells = qrMatrix(facts.link), cover = await loadCover(invite.kind)
  const canvas = document.createElement('canvas')
  canvas.width = INVITE_W; canvas.height = INVITE_H
  const c = canvas.getContext('2d')
  if (!c) throw new Error('浏览器内存不足，海报没有画出来')
  const font = (size: number, weight = 400, mono = false) => { c.font = `${weight} ${size}px ${mono ? 'ui-monospace, "SF Mono", Menlo, Consolas, monospace' : '-apple-system, "SF Pro Text", "PingFang SC", "Microsoft YaHei", sans-serif'}` }
  const text = (s: string, x: number, y: number, color: string, align: CanvasTextAlign = 'left') => { c.fillStyle = color; c.textAlign = align; c.fillText(s, x, y) }
  /** 太长就缩小字号，再不行才截断 */
  const fit = (s: string, x: number, y: number, width: number, size: number, weight: number, color: string) => {
    let now = size
    for (font(now, weight); c.measureText(s).width > width && now > size * 0.6; font(now, weight)) now -= 2
    let out = [...s]
    while (out.length > 1 && c.measureText(out.join('') + (out.length < [...s].length ? '…' : '')).width > width) out = out.slice(0, -1)
    text(out.join('') + (out.length < [...s].length ? '…' : ''), x, y, color)
  }
  const block = (x: number, y: number, w: number, h: number, r: number, lift: number, fill = CARD) => {
    c.fillStyle = EDGE; c.beginPath(); c.roundRect(x, y + lift, w, h, r); c.fill()
    c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); c.strokeStyle = LINE; c.lineWidth = 3; c.stroke()
  }

  paperGround(c, INVITE_W, INVITE_H)
  font(36, 700); text('方桌 · 开桌邀请', 76, 112, CINNABAR)

  // ---- 信纸 ----
  block(56, 160, 968, 850, 40, 9)
  fit(facts.host, 112, 268, 500, 46, 650, SOFT)
  fit(facts.game, 86, 470, 880, 96, 800, INK)

  // 右上角的邮票：齿孔用信纸的颜色在四边打洞
  c.save()
  c.translate(822, 262)
  c.rotate(0.055)
  const sw = 324, sh = 216
  c.shadowColor = 'rgba(38,28,16,.3)'; c.shadowBlur = 16; c.shadowOffsetY = 6
  c.fillStyle = '#fffdf7'; c.fillRect(-sw / 2, -sh / 2, sw, sh)
  c.shadowColor = 'transparent'
  c.fillStyle = '#f3ecde'; c.fillRect(-sw / 2 + 16, -sh / 2 + 16, sw - 32, sh - 32)
  if (cover?.naturalWidth) {
    // 矢量封面没有固有尺寸，按源区域裁会画不出来：整张放大，用裁剪路径框住
    const w = sw - 32, h = sh - 32, k = Math.max(w / cover.naturalWidth, h / cover.naturalHeight), cw = cover.naturalWidth * k, ch = cover.naturalHeight * k
    c.save(); c.beginPath(); c.rect(-w / 2, -h / 2, w, h); c.clip()
    c.drawImage(cover, -cw / 2, -ch / 2, cw, ch)
    c.restore()
  }
  c.strokeStyle = 'rgba(33,27,22,.3)'; c.lineWidth = 2; c.strokeRect(-sw / 2 + 16, -sh / 2 + 16, sw - 32, sh - 32)
  c.fillStyle = CARD
  for (let x = -sw / 2; x <= sw / 2 + 1; x += 18) for (const y of [-sh / 2, sh / 2]) { c.beginPath(); c.arc(x, y, 5.5, 0, Math.PI * 2); c.fill() }
  for (let y = -sh / 2; y <= sh / 2 + 1; y += 18) for (const x of [-sw / 2, sw / 2]) { c.beginPath(); c.arc(x, y, 5.5, 0, Math.PI * 2); c.fill() }
  c.restore()

  c.save()
  c.strokeStyle = 'rgba(38,30,22,.28)'; c.lineWidth = 4; c.setLineDash([14, 12])
  c.beginPath(); c.moveTo(104, 536); c.lineTo(976, 536); c.stroke()
  c.restore()

  // 房间码：六块小木牌，隔着屏幕也念得清
  font(30, 700); text('房间码', 104, 604, CINNABAR)
  const letters = [...facts.code], gap = 14, tile = (872 - gap * (letters.length - 1)) / letters.length
  letters.forEach((ch, i) => {
    const x = 104 + i * (tile + gap)
    block(x, 634, tile, 156, 22, 8, '#fbf1da')
    font(98, 800, true); text(ch, x + tile / 2, 746, INK, 'center')
  })

  let x = 104
  for (const chip of facts.chips) {
    font(33, 700)
    const w = c.measureText(chip).width + 48
    c.fillStyle = '#f3ecde'; c.beginPath(); c.roundRect(x, 834, w, 64, 32); c.fill()
    text(chip, x + 24, 878, INK)
    x += w + 16
  }
  // 这一行有密码时用来提醒，没有时写一句游戏简介
  fit(facts.locked || facts.tagline, 108, 962, 660, 32, 650, facts.locked ? '#8f5c0d' : SOFT)

  // ---- 二维码：四周留足白边，才扫得稳 ----
  const side = 324, left = 76, top = 1064
  block(left, top, side, side, 26, 8)
  const px = Math.floor((side - 8) / (cells.length + 8)), from = (side - px * cells.length) / 2
  c.fillStyle = INK
  cells.forEach((row, j) => row.forEach((dark, i) => { if (dark) c.fillRect(Math.round(left + from) + i * px, Math.round(top + from) + j * px, px, px) }))
  font(50, 800); text(facts.scan[0]!, 446, 1176, INK)
  font(31, 500); text(facts.scan[1]!, 448, 1236, SOFT)
  font(26, 500); text(facts.note, 448, 1364, FAINT)

  // 火漆压在信纸下沿，封住这封邀请
  drawWaxSeal(c, 894, 1000, 196)
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('图片生成失败，请重试'))), 'image/png'))
}
