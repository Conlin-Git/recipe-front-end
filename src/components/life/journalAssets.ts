/** 亲友手账本公共素材：5 种纸材、4 种固定装饰、12 枚方桌主题手绘贴纸与日期/圆印辅助。 */
import type { NoteDoodle, NotePaper, NoteTape } from '../../api/life'

export const TOTAL_JOURNAL_PAGES = 100
export const pageLabel = (page: number) => String(page).padStart(3, '0')
/** 便条在哪一页；旧数据没有页码，都在第 1 页 */
export const pageOf = (n: { page?: number }) => Math.min(TOTAL_JOURNAL_PAGES, Math.max(1, n.page ?? 1))

/**
 * 便条在纸上的位置：x、y 是 0–100。纸的大小各处不同、便条高矮也不同，所以百分之几是「能挪的范围」的百分之几：
 * 0 贴着上边（左边），100 贴着下边（右边），多长的便条都不会掉出纸外。
 */
export const PAPER = { side: 12, head: 42 }
/** 纸上能让便条横着、竖着挪多少像素 */
export const roomOf = (paper: { width: number; height: number }, note: { width: number; height: number }, foot: number) => ({
  wide: Math.max(1, paper.width - PAPER.side * 2 - note.width),
  tall: Math.max(1, paper.height - PAPER.head - foot - note.height),
})

export const JOURNAL_PAPERS: Array<{ id: NotePaper; name: string }> = [
  { id: 'grid', name: '格纹便条' },
  { id: 'kraft', name: '牛皮纸' },
  { id: 'stamp', name: '邮票卡' },
  { id: 'ticket', name: '迷你票根' },
  { id: 'polaroid', name: '拍立得' },
]

export const JOURNAL_TAPES: Array<{ id: NoteTape; name: string }> = [
  { id: 'white', name: '半透和纸' },
  { id: 'plaid', name: '暖格纹' },
  { id: 'sakura', name: '樱花胶带' },
  { id: 'clip', name: '金色回形针' },
]

export const JOURNAL_DOODLES: Array<{ id: Exclude<NoteDoodle, ''>; name: string; svg: string }> = [
  { id: 'ramen', name: '热拉面', svg: '<svg viewBox="0 0 36 36"><path d="M6 19h24c0 7-5 11-12 11S6 26 6 19Z" fill="#e67e51" stroke="#2b2316" stroke-width="1.8"/><path d="M12 15c0-3 2-3 2-6M18 14c0-3 2-3 2-6M24 15c0-3 2-3 2-6" fill="none" stroke="#8c6239" stroke-width="1.6" stroke-linecap="round"/><ellipse cx="18" cy="19" rx="12" ry="3" fill="#fff2c2" stroke="#2b2316" stroke-width="1.6"/></svg>' },
  { id: 'egg', name: '荷包蛋', svg: '<svg viewBox="0 0 36 36"><path d="M10 12c3-5 13-6 17-1 4 4 3 13-3 16-6 3-15 2-17-4-2-4 0-8 3-11Z" fill="#fffdf7" stroke="#2b2316" stroke-width="1.7"/><circle cx="19" cy="18" r="5.5" fill="#f6b93b" stroke="#2b2316" stroke-width="1.5"/><circle cx="17.5" cy="16.5" r="1.4" fill="#fff"/></svg>' },
  { id: 'melon', name: '冰西瓜', svg: '<svg viewBox="0 0 36 36"><path d="M6 24C12 10 24 10 30 24Z" fill="#ef5b5b" stroke="#2b2316" stroke-width="1.8"/><path d="M4.5 24h27c-2 4-6 6-13.5 6S6.5 28 4.5 24Z" fill="#3a9668" stroke="#2b2316" stroke-width="1.8"/><circle cx="15" cy="19" r="1.2" fill="#2b2316"/><circle cx="21" cy="19" r="1.2" fill="#2b2316"/><circle cx="18" cy="15.5" r="1.2" fill="#2b2316"/></svg>' },
  { id: 'dice', name: '木骰子', svg: '<svg viewBox="0 0 36 36"><rect x="7" y="7" width="22" height="22" rx="5" fill="#f3d5a5" stroke="#2b2316" stroke-width="1.8" transform="rotate(-6 18 18)"/><circle cx="13" cy="13" r="1.9" fill="#d94a2b"/><circle cx="18" cy="18" r="1.9" fill="#2b2316"/><circle cx="23" cy="23" r="1.9" fill="#d94a2b"/></svg>' },
  { id: 'gem', name: '红宝石', svg: '<svg viewBox="0 0 36 36"><polygon points="11,9 25,9 30,16 18,29 6,16" fill="#e04f3e" stroke="#2b2316" stroke-width="1.8" stroke-linejoin="round"/><polyline points="6,16 30,16" stroke="#2b2316" stroke-width="1.3"/><polyline points="11,9 14,16 18,29 22,16 25,9" fill="none" stroke="#fff3e0" stroke-width="1.2" opacity="0.7"/></svg>' },
  { id: 'crown', name: '小王冠', svg: '<svg viewBox="0 0 36 36"><path d="M6 25L9 12l6 6 3-8 3 8 6-6 3 13Z" fill="#f6c954" stroke="#2b2316" stroke-width="1.8" stroke-linejoin="round"/><circle cx="18" cy="10" r="2" fill="#d94a2b"/></svg>' },
  { id: 'lamp', name: '暖台灯', svg: '<svg viewBox="0 0 36 36"><path d="M10 18l4-10h8l4 10Z" fill="#f6d365" stroke="#2b2316" stroke-width="1.8"/><line x1="18" y1="18" x2="18" y2="28" stroke="#2b2316" stroke-width="2"/><path d="M12 28h12" stroke="#2b2316" stroke-width="2.2" stroke-linecap="round"/></svg>' },
  { id: 'tea', name: '热茶杯', svg: '<svg viewBox="0 0 36 36"><path d="M8 15h16v9c0 4-3 6-8 6s-8-2-8-6Z" fill="#cfe8d5" stroke="#2b2316" stroke-width="1.8"/><path d="M24 17h3c2 0 3 1.5 3 3s-1 3-3 3h-3" fill="none" stroke="#2b2316" stroke-width="1.8"/><path d="M13 11c0-2 1.5-2 1.5-4M19 11c0-2 1.5-2 1.5-4" fill="none" stroke="#8c6239" stroke-width="1.5" stroke-linecap="round"/></svg>' },
  { id: 'book', name: '翻开书', svg: '<svg viewBox="0 0 36 36"><path d="M6 11c5-2 9 0 12 2 3-2 7-4 12-2v16c-5-2-9 0-12 2-3-2-7-4-12-2Z" fill="#fffdf7" stroke="#2b2316" stroke-width="1.8" stroke-linejoin="round"/><line x1="18" y1="13" x2="18" y2="29" stroke="#2b2316" stroke-width="1.6"/></svg>' },
  { id: 'sakura', name: '樱花枝', svg: '<svg viewBox="0 0 36 36"><circle cx="18" cy="11" r="4.5" fill="#ffb8ce" stroke="#b9415f" stroke-width="1.3"/><circle cx="24" cy="16" r="4.5" fill="#ffb8ce" stroke="#b9415f" stroke-width="1.3"/><circle cx="21" cy="23" r="4.5" fill="#ffb8ce" stroke="#b9415f" stroke-width="1.3"/><circle cx="14" cy="23" r="4.5" fill="#ffb8ce" stroke="#b9415f" stroke-width="1.3"/><circle cx="12" cy="16" r="4.5" fill="#ffb8ce" stroke="#b9415f" stroke-width="1.3"/><circle cx="18" cy="18" r="3" fill="#f6d365"/></svg>' },
  { id: 'ginkgo', name: '银杏叶', svg: '<svg viewBox="0 0 36 36"><path d="M18 27C10 22 6 14 9 9c4 2 7 1 9 5 2-4 5-3 9-5 3 5-1 13-9 18Z" fill="#f2b84b" stroke="#7a4e10" stroke-width="1.7" stroke-linejoin="round"/><line x1="18" y1="25" x2="18" y2="31" stroke="#7a4e10" stroke-width="1.8" stroke-linecap="round"/></svg>' },
  { id: 'snow', name: '冬雪人', svg: '<svg viewBox="0 0 36 36"><circle cx="18" cy="24" r="7.5" fill="#fffdf7" stroke="#2b2316" stroke-width="1.7"/><circle cx="18" cy="13" r="5" fill="#fffdf7" stroke="#2b2316" stroke-width="1.7"/><path d="M13 17h10" stroke="#d94a2b" stroke-width="2.5" stroke-linecap="round"/><circle cx="16.5" cy="12" r="1" fill="#2b2316"/><circle cx="19.5" cy="12" r="1" fill="#2b2316"/></svg>' },
]

export const DOODLE_MAP: Record<string, string> = Object.fromEntries(JOURNAL_DOODLES.map((d) => [d.id, d.svg]))

export const CLIP_SVG = '<svg viewBox="0 0 22 40" width="17" height="32" aria-hidden="true"><path d="M7 10v18c0 4 3 7 6 7s6-3 6-7V9c0-3-2-5-4.5-5S10 6 10 9v16c0 1.5 1 2.5 2.5 2.5S15 26.5 15 25V12" fill="none" stroke="#c4821a" stroke-width="2.4" stroke-linecap="round"/></svg>'

/** 当年显示 12/24，跨年自动补两位年份 25/11/10 */
export function formatNoteDate(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const nowY = new Date().getFullYear()
  const md = `${d.getMonth() + 1}/${d.getDate()}`
  return y === nowY ? md : `${String(y).slice(-2)}/${md}`
}

/** 发布超过 30 天的旧便条微微泛暖 */
export function isAgedNote(iso: string): boolean {
  if (!iso) return false
  const ms = Date.now() - new Date(iso).getTime()
  return ms > 30 * 86_400_000
}

/** 三档小红花/邮戳/烫金圆印 */
export function sealMeta(likes: number): { tier: 'tier-1' | 'tier-2' | 'tier-3'; label: string } {
  if (likes >= 6) return { tier: 'tier-3', label: `✦${likes}` }
  if (likes >= 3) return { tier: 'tier-2', label: `赞${likes}` }
  return { tier: 'tier-1', label: `✿${likes}` }
}
