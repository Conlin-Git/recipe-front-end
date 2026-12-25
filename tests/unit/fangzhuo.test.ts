// @vitest-environment jsdom
/** 方桌改版新增的逻辑：季节与节日、空间归类、牌堆、御神签、像素贴纸编码、录音封装、彩蛋计数。 */
import { readdirSync, readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DECK, DECK_CATEGORIES, deckOf } from '../../src/games/deck'
import { GAMES } from '../../src/games/catalog'
import { SPACES, spaceOf } from '../../src/components/shell/spaces'
import { draw, RANKS, saveFortune, savedFortune, today } from '../../src/components/table/fortunes'
import { decodeArt, encodeArt } from '../../src/components/life/pixelNote'
import { PALETTES } from '../../src/components/toys/pixel'
import { festivalOf, isNight, solsticeDay } from '../../src/design-system/festival'

// 这里测的是平时换季；过年那几天换不了季，另有用例。不然到了那几天跑测试会挂
vi.mock('../../src/design-system/festival', async (load) => ({ ...(await load<object>()), springOf: () => null }))

vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
const day = (text: string) => new Date(`${text}T12:00:00`)
beforeEach(() => { localStorage.clear(); vi.resetModules() })

describe('四季物候', () => {
  it('按月份定季节：三月春、六月夏、九月秋、十二月冬', async () => {
    const { seasonOfMonth } = await import('../../src/design-system/season')
    expect(Array.from({ length: 12 }, (_, m) => seasonOfMonth(m))).toEqual(['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'])
  })
  it('手动选的记住；转回当月的季节就恢复自动；关掉后没有季节也没有节日', async () => {
    const s = await import('../../src/design-system/season')
    expect(s.seasonPref.value).toBe('auto')
    const own = s.season.value!, seen = [s.cycleSeason(), s.cycleSeason(), s.cycleSeason()]
    expect(new Set([...seen, own]).size).toBe(4)
    expect(localStorage.getItem('fz_season')).toBe(seen[2])
    expect(s.cycleSeason()).toBe(own)
    expect(localStorage.getItem('fz_season')).toBe('auto')
    s.setSeason('off')
    expect(s.season.value).toBeNull()
    expect(s.festival.value).toBeNull()
  })
  it('存的值被改坏时当作自动', async () => {
    localStorage.setItem('fz_season', '<img>')
    expect((await import('../../src/design-system/season')).seasonPref.value).toBe('auto')
  })
  it('冬至按公式推，和天文台公布的一致', () => {
    expect([2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028].map(solsticeDay)).toEqual([21, 22, 22, 21, 21, 22, 22, 21])
  })
  it('农历节日：中秋、除夕（二十九和三十都算）、正月初一到初七', () => {
    expect([['2026-09-25', 'midautumn'], ['2025-10-06', 'midautumn'], ['2026-02-16', 'eve'], ['2025-01-28', 'eve'], ['2026-02-17', 'newyear'], ['2026-02-23', 'newyear'], ['2026-12-22', 'solstice']].map(([d]) => festivalOf(day(d!)))).toEqual(['midautumn', 'midautumn', 'eve', 'eve', 'newyear', 'newyear', 'solstice'])
    expect(['2026-02-15', '2026-02-24', '2026-09-24', '2026-12-24', '2026-06-01'].map((d) => festivalOf(day(d)))).toEqual([null, null, null, null, null])
  })
  it('夜猫子时段是 23 点到次日 4 点', () => {
    expect([22, 23, 0, 3, 4, 12].map((h) => isNight(new Date(2026, 5, 1, h)))).toEqual([false, true, true, true, false, false])
  })
})

describe('四大空间', () => {
  it.each([['/', '客厅'], ['/games', '开桌'], ['/games/uno', '开桌'], ['/life/ambience', '开桌'], ['/life/beat', '开桌'], ['/life/pixel', '开桌'], ['/kitchen', '厨房'], ['/life/fridge', '厨房'], ['/life/wall', '客厅'], ['/life/zine/2026-11', '厨房'], ['/study', '书房'], ['/chat/12', '书房'], ['/gaokao/convert', '书房']])('%s 高亮%s', (path, label) => {
    expect(spaceOf(path)?.label).toBe(label)
  })
  it('个人中心不占底栏；相近的地址不会认错', () => {
    expect(spaceOf('/me')).toBeUndefined()
    expect(spaceOf('/studyroom')).toBeUndefined()
    expect(SPACES).toHaveLength(4)
  })
  it('旧地址都有去处', async () => {
    const { router } = await import('../../src/router')
    const go = (path: string) => { const r = router.resolve(path).matched[0]!; return typeof r.redirect === 'function' ? r.redirect(router.resolve(path), router.currentRoute.value) : r.redirect ?? r.name }
    expect(go('/life')).toBe('/kitchen')
    expect(go('/life/typing')).toMatchObject({ path: '/games/typing' })
    expect([go('/life/zine'), go('/life/zine/2026-11'), go('/life/pixel'), go('/chat')]).toEqual(['zine', 'zine', 'pixel', 'chat'])
  })
})

describe('牌堆与封面', () => {
  it('所有游戏加三样小玩具都在，每一类都有牌，没有重复', () => {
    expect(DECK).toHaveLength(GAMES.length + 3)
    expect(new Set(DECK.map((c) => c.id)).size).toBe(DECK.length)
    for (const c of DECK_CATEGORIES) expect(deckOf(c.value).length).toBeGreaterThan(0)
    expect(DECK.slice(0, 6).map((c) => c.id)).toEqual(['lasvegas', 'splendor', 'wingspan', 'avalon', 'nes', 'catan'])
  })
  it('每张牌都有自己的封面，封面里不用系统表情和旧的冷色', () => {
    const files = readdirSync('src/components/games/covers')
    for (const c of DECK) expect(files).toContain(`${c.id}.svg`)
    for (const f of files) {
      const svg = readFileSync(`src/components/games/covers/${f}`, 'utf8')
      expect(svg, f).not.toMatch(/\p{Emoji_Presentation}/u)
      expect(svg, f).not.toMatch(/#(4f46e5|6366f1|06b6d4)/i)
    }
  })
})

describe('御神签', () => {
  it('同一天看到的是同一张，隔天作废；坏数据不认', () => {
    const f = draw(today(), { id: 3, title: '番茄炒蛋' })
    saveFortune(f)
    expect(savedFortune(today())).toEqual(f)
    expect(savedFortune('2000-01-01')).toBeNull()
    localStorage.setItem('fz_omikuji', JSON.stringify({ ...f, game: '没有的游戏' }))
    expect(savedFortune(today())).toBeNull()
    localStorage.setItem('fz_omikuji', '{坏的')
    expect(savedFortune(today())).toBeNull()
  })
  it('抽到的总是目录里能玩出输赢的游戏', () => {
    for (let i = 0; i < 60; i++) { const f = draw('d', null); expect(RANKS).toContain(f.rank); expect(GAMES.find((g) => g.id === f.game)?.board).not.toBe('none') }
  })
})

describe('像素冰箱贴', () => {
  it('编码后能原样还原，透明格和最大的调色盘下标都不丢', () => {
    const cells = Int16Array.from({ length: 256 }, (_, i) => (i % 28) - 1).map((c) => Math.min(c, PALETTES.famicom.colors.length - 1))
    const art = encodeArt(cells, 16, 'famicom')
    expect(art.cells).toMatch(/^[.0-9A-Za-z]{256}$/)
    expect(decodeArt(art)!.cells).toEqual(cells)
  })
  it('认不出的调色盘、尺寸和长度返回空，不会画坏', () => {
    expect([{ size: 16, palette: 'x', cells: '0'.repeat(256) }, { size: 20, palette: 'candy', cells: '0'.repeat(400) }, { size: 16, palette: 'candy', cells: '0' }].map(decodeArt)).toEqual([null, null, null])
  })
})

describe('留声便条', () => {
  it('封成 16kHz 单声道 16 位 WAV；太轻的抬高音量，不会削顶', async () => {
    const { toWav } = await import('../../src/composables/useRecorder')
    const quiet = Float32Array.from({ length: 1600 }, (_, i) => Math.sin(i / 5) * 0.3)
    const v = new DataView(await new Promise<ArrayBuffer>((r) => { const f = new FileReader(); f.onload = () => r(f.result as ArrayBuffer); f.readAsArrayBuffer(toWav(quiet)) }))
    const text = (at: number, n: number) => String.fromCharCode(...Array.from({ length: n }, (_, i) => v.getUint8(at + i)))
    expect([text(0, 4), text(8, 8), text(36, 4)]).toEqual(['RIFF', 'WAVEfmt ', 'data'])
    expect([v.getUint16(22, true), v.getUint32(24, true), v.getUint16(34, true), v.getUint32(40, true)]).toEqual([1, 16000, 16, 3200])
    const peak = Math.max(...Array.from({ length: 1600 }, (_, i) => Math.abs(v.getInt16(44 + i * 2, true))))
    expect(peak).toBeGreaterThan(28000)
    expect(peak).toBeLessThanOrEqual(32767)
  })
})

describe('彩蛋计数', () => {
  it('同一种只算一次，第三种才提示，而且只提示一次', async () => {
    vi.useFakeTimers()
    const { createPinia, setActivePinia } = await import('pinia')
    setActivePinia(createPinia())
    const { trackAct } = await import('../../src/composables/useAchievements'), { toastState } = await import('../../src/composables/useToast')
    trackAct('pet'); trackAct('pet'); trackAct('feed')
    vi.advanceTimersByTime(1000)
    expect(toastState.list).toHaveLength(0)
    trackAct('bell')
    vi.advanceTimersByTime(1000)
    expect(toastState.list.map((t) => t.text)).toEqual([expect.stringContaining('方桌探索家')])
    vi.advanceTimersByTime(9000)
    trackAct('cord')
    vi.advanceTimersByTime(1000)
    expect(toastState.list).toHaveLength(0)
    vi.useRealTimers()
  })
})

it('没登录时集齐的彩蛋，登录后补记到账号，同一账号只记一次', async () => {
  vi.resetModules()
  const unlockAchievement = vi.fn().mockResolvedValue([])
  vi.doMock('../../src/api/rooms', () => ({ unlockAchievement }))
  localStorage.setItem('fz_found', '["pet","feed","bell"]')
  localStorage.removeItem('fz_found_sent')
  const { createPinia, setActivePinia } = await import('pinia')
  setActivePinia(createPinia())
  const { syncFound } = await import('../../src/composables/useAchievements'), { useAuthStore } = await import('../../src/stores/auth')
  await syncFound()
  expect(unlockAchievement).not.toHaveBeenCalled()
  const auth = useAuthStore()
  auth.token = 't'
  auth.user = { id: 7 } as never
  await syncFound()
  await syncFound()
  expect(unlockAchievement.mock.calls).toEqual([['explorer']])
  vi.doUnmock('../../src/api/rooms')
  localStorage.clear()
})

it('昼夜切换立刻给出目标主题，不等光幕动画', async () => {
  const { theme, toggleTheme } = await import('../../src/design-system/theme')
  const was = theme.value
  expect(toggleTheme({ x: 1, y: 1 })).toBe(was === 'dark' ? 'light' : 'dark')
  toggleTheme()
})

it('没写字的便条在列表里说明附了什么', async () => {
  const { noteWords } = await import('../../src/components/life/noteColors')
  expect(noteWords({ text: '带牛奶', kind: 'voice' })).toBe('带牛奶')
  expect(noteWords({ text: '', kind: 'voice' })).toContain('语音')
  expect(noteWords({ text: '', art: { size: 16, palette: 'nes', cells: '' } })).toContain('像素画')
})

it('全站不再出现旧品牌名，存储键保持原名', () => {
  const read = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? read(`${dir}/${f.name}`) : /\.(ts|vue)$/.test(f.name) ? [`${dir}/${f.name}`] : []))
  const files = [...read('src'), 'index.html', 'vite.config.ts']
  expect(files.filter((f) => readFileSync(f, 'utf8').includes('阿福'))).toEqual([])
  const all = files.map((f) => readFileSync(f, 'utf8')).join('')
  for (const key of ['afu_theme', 'afu_sound', 'afu_guest_', 'afu_tip_landscape', 'afu_chunk_reload']) expect(all).toContain(key)
})
