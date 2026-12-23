/** 把志愿表画成一张长图，方便发给家长和老师。直接用 Canvas，不引入截图库。 */
import type { VolunteerList } from '../api/gaokao'
import { fmt } from './gaokao'

const COLORS: Record<string, [string, string]> = { 冲: ['#b45309', '#fef3c7'], 稳: ['#047857', '#d1fae5'], 保: ['#0369a1', '#e0f2fe'] }

export async function drawPoster(list: VolunteerList): Promise<Blob> {
  const W = 750, ROW = 86, HEAD = 190, FOOT = 96
  const H = HEAD + list.items.length * ROW + FOOT
  const canvas = document.createElement('canvas')
  // iOS 画布面积有上限，行数多时降低倍率
  const scale = W * H * 4 > 16_000_000 ? 1 : 2
  canvas.width = W * scale
  canvas.height = H * scale
  const c = canvas.getContext('2d')!
  c.scale(scale, scale)
  const font = (size: number, weight = 400) => { c.font = `${weight} ${size}px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif` }
  const clip = (text: string, width: number) => {
    if (c.measureText(text).width <= width) return text
    let out = text
    while (out && c.measureText(`${out}…`).width > width) out = out.slice(0, -1)
    return `${out}…`
  }
  c.fillStyle = '#f8fafc'; c.fillRect(0, 0, W, H)
  c.fillStyle = '#0f172a'; font(38, 700); c.fillText(clip(list.title, W - 80), 40, 78)
  const p = list.profile
  c.fillStyle = '#64748b'; font(22)
  c.fillText([p.candidate_province, p.track, p.batch, p.rank && `位次 ${fmt(p.rank)}`, p.score && `${p.score} 分`].filter(Boolean).join(' · '), 40, 118)
  c.fillText(`共 ${list.items.length} 个志愿：${(['冲', '稳', '保'] as const).map((t) => `${t} ${list.items.filter((i) => i.tier === t).length}`).join('　')}`, 40, 154)
  list.items.forEach((item, i) => {
    const y = HEAD + i * ROW
    c.fillStyle = '#ffffff'; c.beginPath(); c.roundRect(28, y, W - 56, ROW - 10, 16); c.fill()
    const [ink, soft] = COLORS[item.tier] ?? ['#64748b', '#e2e8f0']
    c.fillStyle = '#94a3b8'; font(20, 600); c.textAlign = 'center'; c.fillText(String(i + 1), 58, y + 46)
    c.fillStyle = soft; c.beginPath(); c.roundRect(82, y + 20, 38, 36, 10); c.fill()
    c.fillStyle = ink; font(20, 700); c.fillText(item.tier.slice(0, 1), 101, y + 45)
    c.textAlign = 'left'; c.fillStyle = '#0f172a'; font(24, 650); c.fillText(clip(item.university_name, 380), 136, y + 36)
    c.fillStyle = '#64748b'; font(18); c.fillText(clip(item.major_name || item.group_name || item.school_province || '', 380), 136, y + 62)
    c.textAlign = 'right'; c.fillStyle = '#0f172a'; font(22, 650); c.fillText(item.min_rank ? fmt(item.min_rank) : item.min_score ? `${item.min_score} 分` : '—', W - 52, y + 36)
    c.fillStyle = '#94a3b8'; font(16); c.fillText(item.min_rank ? '参考最低位次' : '参考最低分', W - 52, y + 60)
    c.textAlign = 'left'
  })
  c.fillStyle = '#94a3b8'; font(17)
  c.fillText('由「阿福」志愿草稿表生成，仅供参考，不构成录取承诺。', 40, H - 52)
  c.fillText('请以省教育考试院与招生院校当年发布为准。', 40, H - 26)
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('图片生成失败'))), 'image/png'))
}
