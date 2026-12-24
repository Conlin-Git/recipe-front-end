// @vitest-environment jsdom
/** 战利品架：只认第一次、按账号分开、存坏了和存不下都不出错、把以前赢过的补上；三十九件都有画；架子上点了有话说，再点去开桌。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive, type App, type Component } from 'vue'
import { TROPHY_ART } from '../../src/components/table/trophyArt'
import { toastState } from '../../src/composables/useToast'
import { GAMES, type RoomKind } from '../../src/games/catalog'
import { useAuthStore } from '../../src/stores/auth'
import { award, mergeWins, reach, trophies, TROPHIES } from '../../src/utils/trophies'

const api = vi.hoisted(() => ({ getStats: vi.fn(), push: vi.fn(), play: vi.fn() }))
vi.mock('../../src/api/rooms', async (load) => ({ ...(await load<object>()), getStats: api.getStats, getAchievements: async () => [] }))
vi.mock('../../src/api/games', () => ({ getTickets: async () => ({ items: [], more: false }) }))
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: api.play, vibrate: () => {} }))
const route = reactive({ path: '/' })
vi.mock('vue-router', () => ({ useRoute: () => route, useRouter: () => ({ push: api.push }) }))

const KEY = 'fz_trophies'
/** 编号是 id 的人的登录凭证，签名不验 */
const token = (id: number) => `x.${btoa(JSON.stringify({ sub: String(id), exp: 4e9 }))}.x`
const login = (id: number | null) => { useAuthStore().token = id === null ? '' : token(id) }
const said = () => toastState.list.map((t) => t.text)
const row = (game: string, wins: number, best = 0) => ({ game, mode: 'solo', plays: 9, wins, best })

let app: App | null = null
const flush = async () => { for (let i = 0; i < 14; i++) await Promise.resolve(); await nextTick() }
const settle = async () => { for (let i = 0; i < 5; i++) { await vi.dynamicImportSettled(); await flush() } }
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)
const $$ = <T extends HTMLElement>(s: string) => [...document.querySelectorAll<T>(s)]
async function mount(component: Component, props: Record<string, unknown> = {}) {
  app = createApp({ render: () => h(component, props) })
  app.use(pinia).mount(document.body.appendChild(document.createElement('div')))
  await settle()
}
let pinia: ReturnType<typeof createPinia>
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 24, 20) })
  localStorage.clear()
  toastState.list.splice(0)
  setActivePinia(pinia = createPinia())
  Object.values(api).forEach((f) => f.mockReset())
  api.getStats.mockResolvedValue([])
  route.path = '/'
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  Element.prototype.animate = vi.fn(() => ({ finished: Promise.resolve(), cancel() {} })) as never
  login(7)
})
afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('记一件', () => {
  it('只认第一次：再赢不改日子，也不再说', () => {
    const first = Date.now()
    expect(award('camelup')).toBe(true)
    vi.setSystemTime(first + 86_400_000)
    expect(award('camelup')).toBe(false)
    expect(trophies()).toEqual({ camelup: first })
    vi.advanceTimersByTime(3000)
    expect(said()).toEqual(['抽屉里多了一件：小骆驼'])
    vi.advanceTimersByTime(9000)
    expect(said()).toEqual([])
  })
  it('等终局演完、结算弹窗出来以后才说，不出声', () => {
    award('seasalt', 7000)
    expect(trophies().seasalt).toBeGreaterThan(0)
    vi.advanceTimersByTime(7500)
    expect(said()).toEqual([])
    vi.advanceTimersByTime(1500)
    expect(said()).toEqual(['抽屉里多了一件：小纸船'])
    expect(api.play).not.toHaveBeenCalled()
  })
  it('跳一跳三十分、方块四十行才算', () => {
    expect([reach('jump', 29), reach('tetris', 39), trophies()]).toEqual([false, false, {}])
    expect([reach('jump', 30), reach('jump', 88), reach('tetris', 41)]).toEqual([true, false, true])
  })
  it('换个账号是另一份，换回来还在；没登录的也单独一份', () => {
    award('uno')
    login(8)
    expect(trophies()).toEqual({})
    expect(award('uno')).toBe(true)
    login(null)
    expect(trophies()).toEqual({})
    award('azul')
    login(7)
    expect(Object.keys(trophies())).toEqual(['uno'])
  })
  it('存坏了当没有，好的那部分留着；下一次赢照样记得上', () => {
    for (const bad of ['{坏的', 'null', '[]', '7', '"x"', '[[1]]', '{"7":null}', '{"7":[1]}', '{"7":{"uno":"昨天","azul":-1,"catan":null,"jump":1e999,"soup":1e300}}']) {
      localStorage.setItem(KEY, bad)
      expect(trophies(), bad).toEqual({})
    }
    localStorage.setItem(KEY, '{"7":{"uno":5,"azul":"坏"},"8":{"catan":6},"9":3}')
    expect([trophies(), award('ticket')]).toEqual([{ uno: 5 }, true])
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ 7: { uno: 5, ticket: Date.now() }, 8: { catan: 6 } })
  })
  it('存不下、读不了都不出错，也不谎报多了一件', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('满了') })
    expect([award('uno'), award('uno')]).toEqual([false, false])
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('不让读') })
    expect([award('uno'), trophies()]).toEqual([false, {}])
    // 以前赢过的这一次照样摆得出来
    expect(mergeWins([row('uno', 2)])).toEqual({ uno: 0 })
    vi.advanceTimersByTime(9000)
    expect(said()).toEqual([])
  })
})

describe('把以前赢过的补上', () => {
  it('赢过的才补，记着日子的不动；跳一跳看最好成绩；不认识的游戏跳过', () => {
    award('uno')
    const at = Date.now()
    expect(mergeWins([row('uno', 3), row('catan', 1), row('azul', 0, 90), row('jump', 0, 31), row('tetris', 0, 99_999), row('没有的游戏', 5), row('toString', 5)])).toEqual({ uno: at, catan: 0, jump: 0 })
    expect(trophies()).toEqual({ uno: at, catan: 0, jump: 0 })
    // 补过的不会在下一次赢时再说「多了一件」
    expect(award('catan')).toBe(false)
  })
  it('跳一跳没到三十分不补', () => expect(mergeWins([row('jump', 0, 29)])).toEqual({}))
})

describe('三十九件', () => {
  const ids = GAMES.map((g) => g.id)
  it('每款都有名字和画，谁和谁都不一样', () => {
    expect([Object.keys(TROPHIES).sort(), Object.keys(TROPHY_ART).sort()]).toEqual([[...ids].sort(), [...ids].sort()])
    expect([ids.length, new Set(Object.values(TROPHIES)).size, new Set(Object.values(TROPHY_ART)).size]).toEqual([39, 39, 39])
  })
  it.each(ids)('%s：画得小、画得完整，带一道高光，没有外链、脚本和 Emoji', (id) => {
    const art = TROPHY_ART[id]
    expect(new TextEncoder().encode(art).length).toBeLessThanOrEqual(700)
    expect(new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${art}</svg>`, 'image/svg+xml').querySelector('parsererror')).toBeNull()
    expect(art).toMatch(/stroke="#fffdf7" stroke-width="[\d.]+" opacity="\.6"/)
    expect(art).not.toMatch(/href|url\(|https?:|<script|<image|<foreignObject|\son\w+=|NaN|undefined/i)
    expect(art + TROPHIES[id]).not.toMatch(/\p{Extended_Pictographic}/u)
    expect(art).not.toMatch(/#(?:4f46e5|6366f1|06b6d4|0{3}\b|0{6}|f{3}\b|f{6})/i)
  })
})

describe('架子', () => {
  const leave = vi.fn()
  const open = async () => { leave.mockReset(); await mount((await import('../../src/components/table/TrophyShelf.vue')).default, { onLeave: leave }) }
  const slot = (id: RoomKind) => $(`[data-trophy="${id}"]`)!
  const talk = () => $('.talk')!.textContent
  const tap = async (id: RoomKind) => { slot(id).click(); await flush() }

  it('顶上写着几件；没拿到的说怎么拿，再点就去开那一桌；拿到的跳一下，说名字和哪天', async () => {
    award('camelup')
    await open()
    expect([$('.tally')!.textContent, $$('.slot').length, $$('.slot.got').length]).toEqual(['1 / 39', 39, 1])
    expect([slot('camelup').textContent!.trim(), slot('catan').textContent!.trim(), $('.bunting')]).toEqual(['小骆驼', '卡坦岛', null])
    await tap('catan')
    expect(talk()).toBe('赢一局《卡坦岛》就有。再点一下去开桌')
    expect([slot('catan').getAttribute('aria-label'), leave.mock.calls.length]).toEqual(['去开桌，《卡坦岛》', 0])
    expect(Element.prototype.animate).not.toHaveBeenCalled()
    await tap('camelup')
    expect(talk()).toBe('小骆驼，2026年12月24日赢下《骆驼大赛》')
    expect(Element.prototype.animate).toHaveBeenCalledTimes(1)
    // 中间点过别的，要重新问一遍才走
    await tap('catan')
    expect(leave).not.toHaveBeenCalled()
    await tap('catan')
    expect(api.push).not.toHaveBeenCalled()
    leave.mock.calls[0]![0]()
    expect(api.push).toHaveBeenCalledWith('/games/catan')
    // 拿到的怎么点都不会走
    await tap('camelup'); await tap('camelup')
    expect(leave).toHaveBeenCalledTimes(1)
  })
  it('没有输赢的和自己玩的，各说各的拿法', async () => {
    await open()
    const all: string[] = []
    for (const id of ['jump', 'tetris', 'nes', 'watch', 'wheel'] as const) { await tap(id); all.push(talk()!) }
    expect(all.map((t) => t.replace('。再点一下去开桌', ''))).toEqual(['《跳一跳》一局跳到 30 分就有', '《俄罗斯方块》一局消满 40 行就有，对战赢一局也行', '打开一次《小霸王全能掌机》就有', '打开一次《同步放映室》就有', '打开一次《聚餐决断器》就有'])
  })
  it('以前赢过的一打开就补上，不编日子；问不到就只摆本机的', async () => {
    api.getStats.mockResolvedValue([row('gomoku', 2)])
    await open()
    expect($('.tally')!.textContent).toBe('1 / 39')
    await tap('gomoku')
    expect(talk()).toBe('黑白子，早就赢下《五子棋》，哪天没记下来')
    app!.unmount(); document.body.replaceChildren()
    localStorage.clear(); award('uno')
    api.getStats.mockRejectedValue(new Error('断网'))
    await open()
    expect([$('.tally')!.textContent, toastState.list.length]).toEqual(['1 / 39', 0])
  })
  it('没登录不去问战绩；问的工夫换了人，战绩不落到后来的人头上', async () => {
    login(null)
    await open()
    expect(api.getStats).not.toHaveBeenCalled()
    app!.unmount(); document.body.replaceChildren()
    login(7)
    let answer = (_: unknown) => {}
    api.getStats.mockReturnValue(new Promise((done) => { answer = done }))
    await open()
    login(8)
    answer([row('catan', 4)])
    await flush()
    expect([trophies(), localStorage.getItem(KEY)]).toEqual([{}, null])
  })
  it('集齐了挂上小彩旗', async () => {
    localStorage.setItem(KEY, JSON.stringify({ 7: Object.fromEntries(GAMES.map((g) => [g.id, 1])) }))
    await open()
    expect([$('.tally')!.textContent, $('.bunting') !== null, $$('.slot:not(.got)').length, talk()]).toEqual(['39 / 39', true, 0, '一件不差，都在这儿了'])
  })
  it('减弱动效时不跳，话照说', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }))
    award('soup')
    await open()
    await tap('soup')
    expect([vi.mocked(Element.prototype.animate).mock.calls.length, talk()]).toEqual([0, '小海龟，2026年12月24日赢下《海龟汤》'])
  })
})

describe('接进抽屉', () => {
  it('和印谱、小摆件并排；进去、退回来焦点跟着走；去开桌时先合上抽屉再走', async () => {
    const closed = vi.fn()
    await mount((await import('../../src/components/table/DeskDrawer.vue')).default, { onClose: closed })
    expect($$('[data-nook]').map((b) => b.dataset.nook)).toEqual(['plates', 'toys', 'trophies'])
    $('[data-nook="trophies"]')!.click(); await settle()
    expect([$('.drawer h2')!.textContent, $$('.slot').length, document.activeElement!.className.includes('back')]).toEqual(['战利品架', 39, true])
    $('.back')!.click(); await settle()
    expect([$('.slot'), document.activeElement]).toEqual([null, $('[data-nook="trophies"]')])
    $('[data-nook="trophies"]')!.click(); await settle()
    const slot = $('[data-trophy="soup"]')!
    slot.click(); await flush()
    slot.click(); await flush()
    expect([closed.mock.calls.length, api.push.mock.calls.length]).toEqual([0, 0])
    vi.advanceTimersByTime(1000); await settle()
    expect([closed.mock.calls.length, api.push.mock.calls]).toEqual([1, [['/games/soup']]])
  })
})
