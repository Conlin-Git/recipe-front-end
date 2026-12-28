// @vitest-environment jsdom
/** 生活、首页、牌桌外壳上的小毛病：连点、离开后还在响、过夜没更新、换账号串徽章、平局的相片。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref, type App, type Component } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

const heard = vi.hoisted(() => ({ sounds: [] as string[], confetti: 0 }))
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load() as object), play: (name: string) => { heard.sounds.push(name) }, vibrate() {} }))
vi.mock('../../src/design-system/motion', async (load) => ({ ...(await load() as object), celebrate: async () => { heard.confetti++ } }))
vi.hoisted(() => {
  Object.assign(globalThis, {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} }, IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
  })
  Element.prototype.scrollTo = (() => {}) as never
  Element.prototype.animate = (() => ({ finished: Promise.resolve(), cancel() {} })) as never
  HTMLCanvasElement.prototype.getContext = (() => null) as never
  HTMLImageElement.prototype.decode = async () => {}
})
const settle = async (n = 10) => { for (let i = 0; i < n; i++) { await new Promise((r) => setTimeout(r, 4)); await nextTick() } }
const $ = <T extends HTMLElement>(css: string) => document.querySelector<T>(css)
const all = <T extends HTMLElement>(css: string) => [...document.querySelectorAll<T>(css)]
const button = (text: string, within = '') => all<HTMLButtonElement>(`${within} button`).find((b) => b.textContent!.includes(text) || (b.getAttribute('aria-label') ?? '').includes(text))!
const jwt = (id: number) => `h.${btoa(JSON.stringify({ sub: String(id), exp: 4e9 }))}.s`
const reply = (data: unknown, status = 200, msg = '') => new Response(JSON.stringify({ code: status === 200 ? 0 : status, data, msg }), { status })
function serve(routes: Array<[RegExp, (url: string, init: RequestInit) => unknown]>) {
  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => { const hit = routes.find(([at]) => at.test(url)), out = hit ? await hit[1](url, init) : null; return out instanceof Response ? out : reply(out) })
  vi.stubGlobal('fetch', fetch)
  return fetch
}
let app: App | null = null
async function mount(view: Component, props: Record<string, unknown> = {}) {
  const pinia = createPinia(); setActivePinia(pinia)
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { render: () => null } }] })
  await router.push('/')
  app = createApp({ render: () => h(view, props) }).use(pinia).use(router)
  app.mount(document.body.appendChild(document.createElement('div')))
  await settle()
  return router
}
const toasts = async () => (await import('../../src/composables/useToast')).toastState.list.map((t) => t.text)
function slowly() { const real = window.getComputedStyle; vi.spyOn(window, 'getComputedStyle').mockImplementation((el, p) => new Proxy(real(el, p), { get: (t, k) => (k === 'transitionDelay' ? '0s' : k === 'transitionDuration' ? '0.18s' : (t as never)[k]) })) }
beforeEach(() => { vi.resetModules(); localStorage.clear(); sessionStorage.clear(); localStorage.setItem('recipe_token', jwt(7)); heard.sounds = []; heard.confetti = 0 })
afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

const dish = { id: 5, title: '红烧肉', category: '家常菜', costtime: '半小时', difficulty: '普通', thumb: '', favnum: 1, description: '', tip: '', ingredients: [], steps: [], reels: ['五花肉', '红烧', '家常菜'] }

it('删打卡时连点：删一次，不冒出英文报错', async () => {
  let deleted = 0
  serve([[/checkins\/1$/, () => { deleted++; return new Response(null, { status: 204 }) }], [/checkins/, () => ({ admin: false, next: null, items: [{ id: 1, recipe_id: null, recipe_name: '面', photo: '', photo_w: 0, photo_h: 0, rating: 4, note: '', likes: 0, liked: false, mine: true, author: '我', avatar: null, created_at: '2026-12-01T00:00:00' }] })]])
  slowly()
  await mount((await import('../../src/views/life/CheckinPage.vue')).default)
  button('删除打卡').click(); await settle(3)
  const sure = all<HTMLButtonElement>('[role=dialog] button').find((b) => b.textContent!.trim() === '删除')!
  sure.click(); await settle(1); sure.click(); await settle(4)
  expect([deleted, await toasts()]).toEqual([1, []])
})

it('撕便条时连点：撕一次，第二下当没点', async () => {
  let deleted = 0
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const note = { id: 1, text: '记得吃瓜', color: 'yellow', emoji: '', x: 10, y: 10, rotate: 0, likes: 0, liked: false, mine: true, author: '我', avatar: null, page: 1, created_at: '2026-12-01T00:00:00' }
  serve([[/notes\/1$/, () => { deleted++; return new Response(null, { status: 204 }) }], [/notes\/pages/, () => ({ total_pages: 100, latest: 1, counts: { 1: 1 } })], [/life\/notes/, () => ({ admin: false, version: 'v', notes: deleted ? [] : [note] })]])
  slowly()
  await mount((await import('../../src/views/life/WallPage.vue')).default)
  const broke = vi.fn()
  app!.config.errorHandler = broke
  button('撕掉这张便条').dispatchEvent(new MouseEvent('click', { bubbles: true })); await settle(3)
  const sure = all<HTMLButtonElement>('[role=dialog] button').find((b) => b.textContent!.trim() === '撕掉')!
  sure.click(); await settle(1); sure.click(); await settle(4)
  expect([deleted, broke.mock.calls.map(([e]) => String(e))]).toEqual([1, []])
  warn.mockRestore()
})

describe('老虎机', () => {
  it('菜还没摇出来就换了页：不在别的页面上响，也不撒彩带', async () => {
    let go!: () => void
    const gate = new Promise<void>((r) => { go = r })
    serve([[/life\/slot/, async () => { await gate; return dish }]])
    const Slot = (await import('../../src/components/life/SlotMachine.vue')).default, on = ref(true)
    await mount({ render: () => (on.value ? h(Slot) : h('i')) })
    $('.again')!.click(); await settle(2)
    expect(heard.sounds).toContain('stamp')
    on.value = false; await settle(2); heard.sounds = []
    go(); await new Promise((r) => setTimeout(r, 3300))
    expect([heard.sounds, heard.confetti]).toEqual([[], 0])
  }, 10_000)
  it('留在这一页：照常停下、报菜名', async () => {
    serve([[/life\/slot/, () => dish]])
    await mount((await import('../../src/components/life/SlotMachine.vue')).default)
    $('.again')!.click(); await new Promise((r) => setTimeout(r, 3300)); await settle(2)
    expect([$('.tray b')?.textContent, heard.confetti]).toEqual(['红烧肉', 1])
  }, 10_000)
})

it('番茄钟：暂停、重置以后标签页不再写着「专注中」，接着走又写回来', async () => {
  serve([])
  await mount((await import('../../src/views/life/AmbiencePage.vue')).default)
  const run = () => new Promise((r) => setTimeout(r, 1300))
  button('开始', '.timer').click(); await run()
  expect(document.title).toMatch(/^24:5\d 专注中$/)
  button('暂停', '.timer').click(); await settle(2)
  expect(document.title).toBe('白噪音调音台 · 方桌')
  button('开始', '.timer').click(); await settle(2)
  expect(document.title).toMatch(/专注中$/)
  button('重置', '.timer').click(); await settle(2)
  expect(document.title).toBe('白噪音调音台 · 方桌')
}, 10_000)

it('首页开着过了夜：切回来重问一次，不把昨天的菜当今天的谜底；同一天里来回切不多问', async () => {
  let asked = 0, done = true
  serve([[/life\/today/, () => { asked++; return { rooms: 0, wordle_done: done, note: '', members: 3 } }], [/life\/wordle/, () => ({ answer: dish })], [/featured/, () => ({ total: 0, notes: [] })], [/conversations|volunteers|zines/, () => []]])
  vi.useFakeTimers({ now: new Date('2026-12-28T21:00:00'), toFake: ['Date'] })
  Element.prototype.getAnimations = (() => []) as never
  await mount((await import('../../src/views/home/HomeView.vue')).default)
  const tile = () => all('.tile').find((t) => t.textContent!.includes('去厨房转转'))!.textContent, back = async () => { document.dispatchEvent(new Event('visibilitychange')); await settle() }
  expect(tile()).toContain('今天的谜底：红烧肉')
  await back()
  expect(asked).toBe(1)
  done = false; vi.setSystemTime(new Date('2026-12-29T08:00:00'))
  await back()
  expect([asked, tile()]).toEqual([2, expect.stringContaining('今日菜谜待猜')])
  expect(tile()).not.toContain('红烧肉')
})

describe('彩蛋徽章按人算', () => {
  async function site() {
    const fetch = serve([[/achievements/, () => []]])
    setActivePinia(createPinia())
    const auth = (await import('../../src/stores/auth')).useAuthStore(), acts = await import('../../src/composables/useAchievements')
    const login = async (id: number) => { auth.setToken(jwt(id)); auth.setUser({ id } as never); await acts.syncFound() }
    const given = () => fetch.mock.calls.filter(([u, i]) => /achievements/.test(u) && i?.method === 'POST').map(([, i]) => JSON.parse(atob(new Headers(i!.headers).get('Authorization')!.split('.')[1]!)).sub)
    return { auth, login, given, ...acts }
  }
  it('上一个人攒齐的，换个账号登录不会白得一枚；新来的从头数', async () => {
    const s = await site()
    await s.login(7)
    for (const act of ['pet', 'feed', 'bell'] as const) s.trackAct(act)
    await s.syncFound()
    s.auth.logout(); await s.login(8)
    expect(s.given()).toEqual(['7'])
    s.trackAct('note'); s.trackAct('dice')
    expect(JSON.parse(localStorage.getItem('fz_found')!)).toEqual(['note', 'dice'])
    s.trackAct('cord'); await s.syncFound()
    expect(s.given()).toEqual(['7', '8'])
  })
  it('没登录时攒的，谁先登录归谁；同一个人退出再登回来，不用重新攒', async () => {
    const s = await site()
    s.auth.logout()
    for (const act of ['pet', 'feed', 'bell'] as const) s.trackAct(act)
    await s.login(7)
    expect(s.given()).toEqual(['7'])
    s.auth.logout(); await s.login(7)
    expect([s.given(), JSON.parse(localStorage.getItem('fz_found')!)]).toEqual([['7'], ['pet', 'feed', 'bell']])
  })
  it('加上这条规矩之前就攒齐、记过账的：认当时记到了谁名下', async () => {
    localStorage.setItem('fz_found', '["pet","feed","bell"]'); localStorage.setItem('fz_found_sent', '7')
    const s = await site()
    await s.login(8)
    expect([s.given(), JSON.parse(localStorage.getItem('fz_found')!)]).toEqual([[], []])
  })
})

describe('猜菜：另一台设备上已经猜完', () => {
  const day = (over = {}) => ({ date: '2026-12-28', max: 6, length: 3, status: 'playing', ingredients: ['五花肉'], more: 0, hints: [], guesses: [{ text: '回锅肉', marks: '012' }], answer: null, next_at: 0, ...over })
  const guess = async (word: string) => { const input = $<HTMLInputElement>('.play input')!; input.value = word; input.dispatchEvent(new Event('input')); await nextTick(); $('.play form')!.dispatchEvent(new Event('submit', { cancelable: true })); await settle() }
  it('再猜就换成最新进度，亮出谜底，不说成过了零点', async () => {
    let now: ReturnType<typeof day> = day()
    serve([[/life\/wordle/, (_, init) => (init.method === 'POST' ? reply(null, 409, '今天已经猜完了，明天再来') : now)]])
    await mount((await import('../../src/views/life/RecipeWordlePage.vue')).default)
    now = day({ status: 'won', guesses: [{ text: '回锅肉', marks: '012' }, { text: '红烧肉', marks: '222' }], answer: dish })
    await guess('糖醋鱼')
    expect([$('.play form'), $('.end')?.textContent, await toasts()]).toEqual([null, expect.stringContaining('答案是红烧肉'), ['这道菜在别的设备上猜完了，谜底在这儿']])
  })
  it('自己早就猜完了，到零点服务端还没换题：不反复提示', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-28T23:59:50') })
    const next_at = new Date('2026-12-29T00:00:00').getTime()
    const f = serve([[/life\/wordle/, () => day({ status: 'won', answer: dish, next_at })]])
    void mount((await import('../../src/views/life/RecipeWordlePage.vue')).default)
    await vi.advanceTimersByTimeAsync(60_000)
    expect([f.mock.calls.length > 1, await toasts()]).toEqual([true, []])
  })
})

it('御神签里的幸运好菜，问方糖以后签自己收起来，不盖住对话', async () => {
  localStorage.setItem('fz_omikuji', JSON.stringify({ day: new Date().toLocaleDateString('sv'), rank: '大吉', poem: '手气如虹', game: 'uno', dish: { id: 5, title: '红烧肉' } }))
  serve([[/recipes\/5/, () => dish], [/checkins/, () => ({ admin: false, next: null, items: [] })]])
  const closed = vi.fn(), router = await mount((await import('../../src/components/table/DailyOmikuji.vue')).default, { onClose: closed })
  button('今日幸运好菜').click(); await settle(5)
  expect(closed).not.toHaveBeenCalled()
  button('少油少盐怎么做').click(); await settle(3)
  expect([closed.mock.calls.length, router.currentRoute.value.path, (await import('../../src/stores/ui')).useUiStore().draft]).toEqual([1, '/chat', '关于「红烧肉」这道菜，少油少盐怎么做？'])
})

describe('拍立得的称号', () => {
  const player = (name: string, win: boolean, score = 1) => ({ name, score, win, me: name === '我' })
  const shot = async (headline: string, ranking: object[]) => { serve([]); const { GAMES } = await import('../../src/games/catalog'); await mount((await import('../../src/components/games/PolaroidRecap.vue')).default, { meta: GAMES.find((g) => g.id === 'gomoku'), headline, ranking }); return $('canvas')!.getAttribute('aria-label') }
  it('平局不写成输了', async () => { expect(await shot('平局', [player('我', false), player('小林', false)])).toBe('《五子棋》平局，棋逢对手') })
  it('输了、合作失败照旧', async () => {
    expect(await shot('小林获胜', [player('小林', true, 2), player('我', false)])).toContain('重在参与')
    app!.unmount(); document.body.replaceChildren()
    expect(await shot('挑战失败', [player('我', false), player('小林', false)])).toContain('虽败犹荣')
  })
})

describe('开局设置按真正开局的人数算', () => {
  async function setup(id: string) {
    serve([])
    const { GAMES } = await import('../../src/games/catalog'), { loadGame } = await import('../../src/games/core/registry')
    await mount((await import('../../src/components/games/GameSetup.vue')).default, { meta: GAMES.find((g) => g.id === id), module: await loadGame(id as never), creating: false })
  }
  it('决断器：自己玩没有「每人等权」，和朋友联机才有', async () => {
    await setup('wheel')
    button('房规', '.start-config').click(); await settle(3)
    expect($('[data-option=xEqualSeats]')).toBeNull()
    button('就这样').click(); await settle(3)
    all('[aria-label="游戏方式"] [role=radio]').find((b) => b.textContent!.includes('联机'))!.click(); await settle(2)
    button('房规', '.start-config').click(); await settle(3)
    expect($('[data-option=xEqualSeats]')).not.toBeNull()
  })
})

it('朱砂印的干支：2027 年从正月初一起就是丁未年，前一天还是丙午年', async () => {
  const { ganzhi } = await import('../../src/utils/cinnabar'), year = (d: Date) => ganzhi(d).slice(0, 3)
  expect([new Date(2027, 0, 1, 12), new Date(2027, 1, 5, 23, 59), new Date(2027, 1, 6, 0, 1), new Date(2027, 1, 7, 12), new Date(2027, 11, 31, 12)].map(year)).toEqual(['丙午年', '丙午年', '丁未年', '丁未年', '丁未年'])
  expect([new Date(2026, 1, 16, 12), new Date(2026, 1, 17, 12), new Date(2026, 11, 28, 12)].map(year)).toEqual(['乙巳年', '丙午年', '丙午年'])
  expect(ganzhi(new Date(2026, 11, 28, 12))).toBe('丙午年 丙子日')
})
