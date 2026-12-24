/**
 * 给新便条找个空位：随手抽一批候选点，挑把别人盖得最少的那个。
 *
 * 位置存的是百分比，手机和电脑的纸、便条都不一样大，同一个百分比盖住的多少也不同，所以两种尺寸一起打分。
 * 只决定新贴的这张，已经贴着的一张都不动。
 */
import { listNotes, type Note } from '../../api/life'
import { PAPER, pageOf, roomOf, TOTAL_JOURNAL_PAGES as TOTAL } from './journalAssets'

/** 一页贴到这么多张就算挤了：再多，怎么摆都会盖住别人 */
export const CROWDED = 10

/** 占多大地方只看这几样；录音、像素画只看有没有 */
export type NoteShape = Pick<Note, 'text' | 'paper' | 'doodle'> & { art?: unknown; voice?: unknown }
export type PlacedNote = NoteShape & Pick<Note, 'x' | 'y'>

/** 手账页上最小的手机纸面和电脑单页；便条宽度、下沿留白和 WallPage.vue 一致。手机屏幕高的更宽松，按最挤的算 */
const SHEETS = [{ width: 330, height: 381, note: 146, foot: 14 }, { width: 466, height: 535, note: 174, foot: 48 }]
type Sheet = (typeof SHEETS)[number]
const TRIES = 200
/** 每张旧便条上点 7×7 个点，数新便条盖住几个 */
const DOTS = 7

/** 便条大概多高：照着 JournalNote.vue 的字号、行高和留白估，差十几像素不影响挑位置 */
export function heightOf(note: NoteShape, width: number): number {
  const polaroid = note.paper === 'polaroid', perLine = Math.floor((width - 22) / 13.5)
  // 英文、数字按半个字算
  const wide = (line: string) => [...line].reduce((sum, c) => sum + (c > '\u2e7f' ? 1 : 0.55), 0)
  const lines = note.text ? note.text.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(wide(line) / perLine)), 0) : 0
  const words = lines ? lines * 20 + (polaroid ? 2 : 12) : 0
  const picture = polaroid ? (note.art ? 94 : note.doodle ? 60 : 0) : note.art ? 84 : 0
  return Math.max(108, 53 + words + picture + (note.voice ? 35 : 0))
}

function boxAt(sheet: Sheet, note: NoteShape, x: number, y: number) {
  // 再长的便条也不会比纸高，和 JournalNote.vue 的 max-height 一致
  const width = sheet.note, height = Math.min(sheet.height - 62, heightOf(note, width)), room = roomOf(sheet, { width, height }, sheet.foot)
  const left = PAPER.side + (x / 100) * room.wide, top = PAPER.head + (y / 100) * room.tall
  return { left, top, right: left + width, bottom: top + height }
}
type Box = ReturnType<typeof boxAt>
type Dot = [x: number, y: number]
const under = (b: Box, [x, y]: Dot) => x > b.left && x < b.right && y > b.top && y < b.bottom
const dotsOn = (b: Box) => Array.from({ length: DOTS * DOTS }, (_, i): Dot => [b.left + ((i % DOTS + 0.5) / DOTS) * (b.right - b.left), b.top + ((Math.floor(i / DOTS) + 0.5) / DOTS) * (b.bottom - b.top)])
/** 露着的越少，再盖一块就越贵：宁可多盖一点宽敞的，也不把快看不见的那张盖死 */
const worry = (left: number) => 1 / (left + 3) ** 2

/** notes 按贴上去的先后排，后贴的盖在上面。空页上就是随手一贴。random 只给测试用 */
export function findSpot(notes: PlacedNote[], mine: NoteShape, random: () => number = Math.random): { x: number; y: number } {
  // 两种纸上，每张旧便条现在还露着哪些点
  const sheets = SHEETS.map((sheet) => {
    const boxes = notes.map((n) => boxAt(sheet, n, n.x, n.y))
    return { sheet, seen: boxes.map((b, i) => dotsOn(b).filter((dot) => !boxes.some((over, j) => j > i && under(over, dot)))) }
  })
  let best = { x: 0, y: 0 }, least = Infinity
  for (let i = 0; i < TRIES && least > 0; i++) {
    const at = { x: Math.round(2 + random() * 96), y: Math.round(2 + random() * 96) }
    let cost = 0
    for (const { sheet, seen } of sheets) {
      const box = boxAt(sheet, mine, at.x, at.y)
      for (const dots of seen) cost += worry(dots.filter((dot) => !under(box, dot)).length) - worry(dots.length)
    }
    if (cost < least) { least = cost; best = at }
  }
  return best
}

/** 从这页往后找第一张还没贴满的；一直满到最后一页就从头找，整本都满了还是这一页 */
export function roomyFrom(page: number, counts: Record<string, number>): number {
  for (let i = 0; i < TOTAL; i++) { const p = ((page - 1 + i) % TOTAL) + 1; if ((counts[p] ?? 0) < CROWDED) return p }
  return page
}

/** 去看这页贴着什么最多等这么久，贴便条不能被它拖住 */
const PATIENCE = 1500
/** 贴到第 page 页的哪儿。held 是手上已有的这页便条，没有就现取一次；取不到就随手一贴 */
export async function spotOn(page: number, mine: NoteShape, held?: PlacedNote[]): Promise<{ x: number; y: number }> {
  let notes = held
  if (!notes) try {
    const data = await Promise.race([listNotes('', { from: page, span: 1 }), new Promise<null>((done) => setTimeout(done, PATIENCE, null))])
    if (data && 'notes' in data) notes = data.notes.filter((n) => pageOf(n) === page)
  } catch { /* 取不到也照样贴 */ }
  return findSpot(notes ?? [], mine)
}
