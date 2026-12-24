// @vitest-environment jsdom
/** 贴新便条自动找空位：连着贴十张还看得见，满了往后翻，自己挑的页照贴；查不到这页有什么也不耽误贴。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, type App, type Component } from 'vue'

vi.mock('../../src/api/life', () => ({ listNotes: vi.fn(), getNotePages: vi.fn(), createNote: vi.fn(), createVoiceNote: vi.fn() }))
vi.mock('../../src/design-system/sound', () => ({ play: () => {}, vibrate: () => {}, audioContext: () => ({}), duck: () => {} }))
vi.mock('../../src/composables/useAchievements', () => ({ announceUnlocked: () => {}, trackAct: () => {}, earn: async () => {} }))
vi.mock('../../src/stores/auth', () => ({ useAuthStore: () => ({ setUser: () => {} }) }))
import * as api from '../../src/api/life'
import { PAPER, roomOf } from '../../src/components/life/journalAssets'
import NoteComposer from '../../src/components/life/NoteComposer.vue'
import { CROWDED, findSpot, heightOf, roomyFrom, spotOn, type NoteShape, type PlacedNote } from '../../src/components/life/noteSpot'
import PixelPage from '../../src/views/life/PixelPage.vue'

/** 每次都一样的随机数 */
function dice(seed: number) {
  let s = seed
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const WORDS = ['晚上带杯奶茶～', '冰箱里的西瓜记得吃，别放坏了', '周六来我家打牌吧，带上你的好手气，输的人洗碗', '牛奶喝完了', '今天的红烧肉太香了，下次少放一点糖，多炖二十分钟，配米饭能吃三碗', '生日快乐！']
type Sheet = { width: number; height: number; note: number; foot: number }
const SMALL: Sheet = { width: 330, height: 381, note: 146, foot: 14 }, TALL: Sheet = { width: 330, height: 494, note: 146, foot: 14 }, DESK: Sheet = { width: 466, height: 535, note: 174, foot: 48 }
/** 按手账页的算法摆到纸上：左、上、右、下 */
function boxes(notes: PlacedNote[], s: Sheet) {
  return notes.map((n) => {
    const height = Math.min(s.height - 62, heightOf(n, s.note)), room = roomOf(s, { width: s.note, height }, s.foot)
    const left = PAPER.side + (n.x / 100) * room.wide, top = PAPER.head + (n.y / 100) * room.tall
    return [left, top, left + s.note, top + height] as const
  })
}
/** 后贴的盖在上面：每张被盖住几成 */
const buried = (all: ReturnType<typeof boxes>) => all.map(([l, t, r, b], i) => {
  let hid = 0
  for (let k = 0; k < 400; k++) { const x = l + (((k % 20) + 0.5) / 20) * (r - l), y = t + ((Math.floor(k / 20) + 0.5) / 20) * (b - t); if (all.some((o, j) => j > i && x > o[0] && x < o[2] && y > o[1] && y < o[3])) hid++ }
  return hid / 400
})

describe('挑位置', () => {
  /** 连着贴十张、贴满 200 页：被盖住超过八成的占百分之几 */
  function lost(place: (notes: PlacedNote[], mine: NoteShape, random: () => number) => { x: number; y: number }) {
    const random = dice(7), count = new Map([SMALL, TALL, DESK].map((s) => [s, 0]))
    for (let page = 0; page < 200; page++) {
      const notes: PlacedNote[] = []
      for (let i = 0; i < 10; i++) { const mine = { text: WORDS[Math.floor(random() * WORDS.length)]! }; notes.push({ ...mine, ...place(notes, mine, random) }) }
      for (const [s, n] of count) {
        const all = boxes(notes, s)
        for (const [l, t, r, b] of all) expect(l >= 0 && t >= PAPER.head && r <= s.width && b <= s.height).toBe(true)
        count.set(s, n + buried(all).filter((v) => v > 0.8).length)
      }
    }
    return [...count.values()].map((n) => n / 20)
  }
  it('连着贴十张：手机、电脑上被盖住八成以上的都很少，也不掉出纸外', () => {
    const [small, tall, desk] = lost(findSpot), before = lost((_, __, random) => ({ x: Math.round(8 + random() * 72), y: Math.round(10 + random() * 60) }))
    for (const share of before) expect(share).toBeGreaterThan(35) // 原来随手一贴
    expect(small).toBeLessThan(15)
    expect(tall).toBeLessThan(4)
    expect(desk).toBeLessThan(2)
  })
  it('空页上随手一贴，每次不一样；录了音、画了画的按更高的算', () => {
    const spots = new Set(Array.from({ length: 20 }, (_, i) => { const { x, y } = findSpot([], { text: '你好' }, dice(i)); expect(x >= 0 && x <= 100 && y >= 0 && y <= 100).toBe(true); return `${x},${y}` }))
    expect(spots.size).toBeGreaterThan(15)
    const [plain, voice, art, long] = [{ text: '' }, { text: '晚上见，别迟到啦，记得带伞', voice: {} }, { text: '', art: {} }, { text: '一二三四五六七八九\n'.repeat(5) }].map((n) => heightOf(n, 146))
    expect([plain, voice! > plain!, art! > plain!, long! > voice!]).toEqual([108, true, true, true])
  })
  it('一角已经贴着一张：新的绕开它，旧的一动不动', () => {
    const old = [Object.freeze({ text: '你好', x: 0, y: 0 })]
    for (let i = 0; i < 20; i++) expect(Math.max(...buried(boxes([...old, { text: '你好', ...findSpot(old, { text: '你好' }, dice(i)) }], SMALL)))).toBeLessThan(0.05)
    expect(old).toEqual([{ text: '你好', x: 0, y: 0 }])
  })
  it('满了往后找第一张没满的；到底了从头找，全满就还是这页', () => {
    const full = (...pages: number[]) => Object.fromEntries(pages.map((p) => [p, CROWDED]))
    expect([roomyFrom(42, { 42: 9 }), roomyFrom(42, full(42, 43)), roomyFrom(100, full(100, 1)), roomyFrom(5, full(...Array.from({ length: 100 }, (_, i) => i + 1)))]).toEqual([42, 44, 2, 5])
  })
})

describe('这页贴着什么', () => {
  beforeEach(() => { vi.mocked(api.listNotes).mockReset() })
  afterEach(() => { vi.useRealTimers() })
  const inside = ({ x, y }: { x: number; y: number }) => x >= 0 && x <= 100 && y >= 0 && y <= 100
  it('手上有就不再问；没有就只取这一页，别的页不算数', async () => {
    expect(inside(await spotOn(7, { text: '你好' }, []))).toBe(true)
    expect(api.listNotes).not.toHaveBeenCalled()
    vi.mocked(api.listNotes).mockResolvedValue({ admin: false, notes: [{ text: '你好', page: 7, x: 0, y: 0 }, { text: '隔壁', page: 8, x: 100, y: 100 }] as api.Note[] })
    const spot = await spotOn(7, { text: '你好' })
    expect(vi.mocked(api.listNotes).mock.calls).toEqual([['', { from: 7, span: 1 }]])
    expect(buried(boxes([{ text: '你好', x: 0, y: 0 }, { text: '你好', ...spot }], SMALL))[0]).toBeLessThan(0.05)
  })
  it('取不到、迟迟没回音：随手一贴，不耽误', async () => {
    vi.mocked(api.listNotes).mockRejectedValueOnce(new Error('断网'))
    expect(inside(await spotOn(7, { text: '你好' }))).toBe(true)
    vi.useFakeTimers()
    vi.mocked(api.listNotes).mockImplementationOnce(() => new Promise(() => {}))
    const waiting = spotOn(7, { text: '你好' })
    await vi.advanceTimersByTimeAsync(1500)
    expect(inside(await waiting)).toBe(true)
  })
})

describe('贴的时候', () => {
  let app: App | null = null
  const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); await nextTick() }
  async function mount(view: Component, props: object = {}) {
    app = createApp({ render: () => h(view, props) })
    app.mount(document.body.appendChild(document.createElement('div')))
    await settle()
  }
  const q = <T extends HTMLElement>(css: string) => document.querySelector<T>(css)!
  const on = (page: number, count: number) => Array.from({ length: count }, (_, i) => ({ id: i + 1, text: '你好', page, x: 0, y: 0 }) as api.Note)
  async function write() {
    const area = q<HTMLTextAreaElement>('.compose textarea')
    area.value = '晚上带杯奶茶'; area.dispatchEvent(new Event('input')); await nextTick()
    q('.compose').dispatchEvent(new Event('submit', { cancelable: true })); await settle()
    return vi.mocked(api.createNote).mock.calls.at(-1)![0]
  }
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
    for (const f of Object.values(api)) if (vi.isMockFunction(f)) f.mockReset()
    vi.mocked(api.createNote).mockResolvedValue({ id: 5, unlocked: [] })
    vi.mocked(api.listNotes).mockImplementation(async (_, at) => ({ admin: false, notes: on(at!.from, 1) }))
  })
  afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('首页：最近那页满十张就往后翻到没满的，并绕开那页已有的', async () => {
    vi.mocked(api.getNotePages).mockResolvedValue({ total_pages: 100, latest: 42, counts: { 42: 10, 43: 12, 44: 1 } })
    await mount(NoteComposer, { open: true, quick: true })
    expect([q<HTMLInputElement>('.pager input').value, q('.tally').textContent]).toEqual(['44', '已有 1 张'])
    const sent = await write()
    expect([sent.page, vi.mocked(api.listNotes).mock.calls]).toEqual([44, [['', { from: 44, span: 1 }]]])
    expect(buried(boxes([{ text: '你好', x: 0, y: 0 }, sent], SMALL))[0]).toBeLessThan(0.05)
  })
  it('首页：自己挑了挤的页，照贴，只提醒一句', async () => {
    vi.mocked(api.getNotePages).mockResolvedValue({ total_pages: 100, latest: 42, counts: { 42: 10, 43: 1 } })
    await mount(NoteComposer, { open: true, quick: true })
    q('.pager [aria-label="往前一页"]').click(); await nextTick()
    expect([q<HTMLInputElement>('.pager input').value, q('.tally').textContent]).toEqual(['42', '已有 10 张这页有点挤了'])
    expect((await write()).page).toBe(42)
  })
  it('手账本：翻开哪页贴哪页，满了也不换；用手上现成的，不再去取', async () => {
    const held = vi.fn((page: number) => on(page, page === 7 ? 10 : 1))
    await mount(NoteComposer, { open: true, page: 7, pageChoices: [7, 8], held })
    expect(q('.compose .row').textContent).toContain('这页有点挤了')
    expect([(await write()).page, vi.mocked(api.listNotes).mock.calls.length, vi.mocked(api.getNotePages).mock.calls.length]).toEqual([7, 0, 0])
  })
  it('像素画：仍然贴第 1 页，再满也不换，只是绕开已有的', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(new Proxy({}, { get: () => () => ({ data: [] }), set: () => true }) as never)
    localStorage.setItem('afu_pixel', JSON.stringify({ size: 16, palette: 'famicom', cells: Array(256).fill(1) }))
    vi.mocked(api.listNotes).mockResolvedValue({ admin: false, notes: on(1, 12) })
    await mount(PixelPage)
    ;[...document.querySelectorAll('button')].find((b) => b.textContent!.includes('手账本'))!.click()
    await settle()
    const sent = vi.mocked(api.createNote).mock.calls[0]![0]
    expect([sent.page ?? 1, vi.mocked(api.listNotes).mock.calls]).toEqual([1, [['', { from: 1, span: 1 }]]])
    expect(buried(boxes([{ text: '你好', x: 0, y: 0 }, { ...sent }], SMALL))[0]).toBeLessThan(0.05)
  })
})
