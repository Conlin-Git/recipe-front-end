// @vitest-environment jsdom
/** 桌底的冷统计和暗语、抽屉拉过头、印谱、摆件架。抽屉原来的行为由 desk-drawer.test.ts 看着，这里只看新添的。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive, type App, type Component } from 'vue'
import { keepStamp, stampHistory, type Stamped } from '../../src/utils/cinnabar'
import { carve, clockOf, cups, NOTE_MAX, satDown, tally, underDesk } from '../../src/utils/deskTally'

const m = vi.hoisted(() => {
  const none = (..._: unknown[]) => {}, state = { calm: false, coarse: false, play: none, act: none }
  Object.assign(globalThis, { matchMedia: (q: string) => ({ matches: q.includes('reduced-motion') ? state.calm : state.coarse && q.includes('coarse'), addEventListener: () => {}, removeEventListener: () => {} }) })
  return state
})
const play = vi.fn(), act = vi.fn()
Object.assign(m, { play, act })
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: (...a: unknown[]) => m.play(...a), vibrate: () => {} }))
vi.mock('../../src/composables/useAchievements', () => ({ trackAct: (...a: unknown[]) => m.act(...a) }))
vi.mock('../../src/api/games', () => ({ getTickets: vi.fn(async () => ({ items: [], more: false })) }))
vi.mock('../../src/api/rooms', async (load) => ({ ...(await load<object>()), getAchievements: vi.fn(async () => []) }))
const route = reactive({ path: '/' })
vi.mock('vue-router', () => ({ useRoute: () => route }))

let app: App | null = null
const flush = async () => { for (let i = 0; i < 14; i++) await Promise.resolve(); await nextTick() }
const settle = async () => { for (let i = 0; i < 5; i++) { await vi.dynamicImportSettled(); await flush() } }
async function mount(component: Component, props: Record<string, unknown> = {}) {
  app = createApp({ render: () => h(component, props) })
  app.use(createPinia()).mount(document.body.appendChild(document.createElement('div')))
  await settle()
}
const drop = () => { app?.unmount(); app = null }
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)
const $$ = <T extends HTMLElement>(s: string) => [...document.querySelectorAll<T>(s)]
function point(type: string, y: number, el: EventTarget, at = performance.now()) { const e = new PointerEvent(type, { clientX: 100, clientY: y, bubbles: true, cancelable: true }); Object.defineProperty(e, 'timeStamp', { value: at }); el.dispatchEvent(e) }
const key = async (el: Element, k: string, init: KeyboardEventInit = {}) => { const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }); el.dispatchEvent(e); await flush(); return e }
const type = async (el: HTMLInputElement, text: string) => { el.value = text; el.dispatchEvent(new Event('input', { bubbles: true })); await flush() }

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 24, 20) })
  localStorage.clear()
  m.calm = m.coarse = false
  route.path = '/'
  play.mockClear(); act.mockClear()
  HTMLCanvasElement.prototype.getContext = (() => null) as never
  Element.prototype.setPointerCapture = () => {}
  Element.prototype.animate = (() => ({ finished: Promise.resolve(), cancel() {} })) as never
  for (const [k, v] of [['clientWidth', 280], ['clientHeight', 160]] as const) Object.defineProperty(HTMLElement.prototype, k, { configurable: true, value: v })
})
afterEach(() => { drop(); vi.useRealTimers(); vi.restoreAllMocks(); document.body.replaceChildren() })

describe('桌底冷统计', () => {
  it('各记各的；暗语最多三十六个字，刻的时候不冲掉次数', () => {
    tally('lamps'); tally('lamps'); tally('knocks')
    expect(carve(`  ${'字'.repeat(50)}  `)).toBe(true)
    tally('tears')
    expect(underDesk()).toEqual({ lamps: 2, knocks: 1, stamps: 0, tears: 1, latest: null, note: '字'.repeat(NOTE_MAX) })
  })
  it('凌晨两点比晚上十点更晚，早上六点重新算起', () => {
    const at = (hour: number, minute = 0) => satDown(new Date(2026, 11, 24, hour, minute)), shown = () => clockOf(underDesk().latest!)
    at(6); expect(shown()).toBe('06:00')
    at(22, 5); expect(shown()).toBe('22:05')
    at(14); expect(shown()).toBe('22:05')
    at(2, 30); expect(shown()).toBe('02:30')
    at(23, 59); expect(shown()).toBe('02:30')
    at(5, 59); expect(shown()).toBe('05:59')
    at(6, 1); expect(shown()).toBe('05:59')
  })
  it('存坏了退回零，存不了也不出错', () => {
    const blank = { lamps: 0, knocks: 0, stamps: 0, tears: 0, latest: null, note: '' }
    for (const bad of [null, [], 'x', 7, [1, 2], {}, { lamps: 'a', knocks: -3, latest: 9999, note: 5 }]) { localStorage.setItem('fz_under_desk', JSON.stringify(bad)); expect(underDesk(), JSON.stringify(bad)).toEqual(blank) }
    localStorage.setItem('fz_under_desk', '{坏的')
    expect(underDesk()).toEqual(blank)
    for (const bad of [null, [], 'x', { saved: 'a' }]) { localStorage.setItem('fz_cups', JSON.stringify(bad)); expect(cups()).toEqual({ saved: 0, lost: 0 }) }
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('满了') })
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('不让读') })
    tally('lamps')
    expect([carve('x'), underDesk().lamps]).toEqual([false, 0])
  })
})

describe('底板背面', () => {
  const wall = async () => mount((await import('../../src/components/table/UnderDeskWall.vue')).default)
  it('写着这台设备上的数；刻一句，留着下次看', async () => {
    localStorage.setItem('fz_cups', JSON.stringify({ saved: 3, lost: 1 }))
    tally('knocks'); satDown(new Date(2026, 11, 24, 1, 20))
    await wall()
    const facts = Object.fromEntries($$('dl div').map((d) => [d.querySelector('dt')!.textContent, d.querySelector('dd')!.textContent]))
    expect(facts).toMatchObject({ 救下的杯子: '3 只', 摔碎的杯子: '1 只', 敲过桌子: '1 次', 最晚一次开桌: '01:20' })
    expect($('blockquote p')!.textContent).toContain('还空着')
    await type($('input')!, ' 冬至连打三把璀璨宝石 ')
    $('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); await flush()
    expect([$('blockquote p')!.textContent, $<HTMLInputElement>('input')!.value]).toEqual(['冬至连打三把璀璨宝石', ''])
    drop(); document.body.replaceChildren()
    await wall()
    expect($('blockquote p')!.textContent).toBe('冬至连打三把璀璨宝石')
  })
  it('空的刻不上去；暗语一律按纯文字显示；存不了就说一声，原来那句还在', async () => {
    carve('原来那句')
    await wall()
    expect($<HTMLButtonElement>('form button')!.disabled).toBe(true)
    await type($('input')!, '<img src=x onerror=1>')
    $('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); await flush()
    expect([$('blockquote p')!.textContent, $('blockquote img')]).toEqual(['<img src=x onerror=1>', null])
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('满了') })
    const { toastState } = await import('../../src/composables/useToast')
    await type($('input')!, '新的')
    $('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); await flush()
    expect([$('blockquote p')!.textContent, toastState.list.at(-1)?.text]).toEqual(['<img src=x onerror=1>', expect.stringContaining('刻不上去')])
  })
})

describe('抽屉拉过头', () => {
  const closed = vi.fn()
  const sheet = () => $('.drawer')!, lip = () => $('.lip')!, under = () => $('.under') !== null, title = () => $('.drawer h2')!.textContent
  async function open(view: '' | 'plates' | 'toys' | 'under' = '') {
    closed.mockReset()
    const pinia = createPinia()
    setActivePinia(pinia)
    const ui = (await import('../../src/stores/ui')).useUiStore()
    ui.drawerView = view
    const Drawer = (await import('../../src/components/table/DeskDrawer.vue')).default
    app = createApp({ render: () => h(Drawer, { onClose: closed }) })
    app.use(pinia).mount(document.body.appendChild(document.createElement('div')))
    await settle()
    return ui
  }
  /** 抓着前板从 700 一点点挪到 to */
  function pull(to: number, step = 5) { point('pointerdown', 700, lip()); for (let y = 700; Math.abs(y - to) > 0.1; y += Math.sign(to - y) * Math.min(step, Math.abs(to - y))) { vi.advanceTimersByTime(16); point('pointermove', y, lip()) } vi.advanceTimersByTime(16); point('pointermove', to, lip()) }
  const release = async (y: number) => { vi.advanceTimersByTime(200); point('pointerup', y, lip()); lip().click(); await settle() }

  it('往外拉：越拉越沉，没过线松手弹回；过了线翻到桌底，松手那一下不会把抽屉关上', async () => {
    await open()
    pull(600)
    await flush()
    // 使了一百的劲只动四十五
    expect(sheet().style.translate).toBe('0 -45.0px')
    expect($('.creak')!.textContent).toBe('好像还能拉？')
    await release(600)
    expect([under(), sheet().style.translate, $('.creak'), closed.mock.calls.length]).toEqual([false, '', null, 0])
    pull(540)
    await settle()
    expect([under(), title(), sheet().style.translate, $('.creak')]).toEqual([true, '底板背面', '', null])
    expect(act).toHaveBeenCalledWith('under')
    await release(540)
    vi.advanceTimersByTime(1000); await settle()
    expect([under(), closed.mock.calls.length]).toEqual([true, 0])
  })
  it('往下推照旧是关', async () => {
    await open()
    pull(840)
    await release(840)
    vi.advanceTimersByTime(1000); await settle()
    expect([closed.mock.calls.length, act.mock.calls.length]).toEqual([1, 0])
  })
  it('翻过去以后还能往下推着关，也能退回来；退回来焦点和格子都正常', async () => {
    await open()
    pull(540); await settle(); await release(540)
    expect(document.activeElement!.className).toContain('back')
    ;(document.activeElement as HTMLElement).click(); await settle()
    expect([under(), $$('[data-cell]').length > 0]).toEqual([false, true])
    expect(sheet().contains(document.activeElement)).toBe(true)
    pull(540); await settle(); await release(540)
    expect(under()).toBe(true)
    pull(840); await release(840)
    vi.advanceTimersByTime(1000); await settle()
    expect(closed).toHaveBeenCalledTimes(1)
  })
  it('进了某一格再往上拉，只动一点点，不翻桌底', async () => {
    await open()
    $('[data-cell="fortunes"]')!.click(); await settle()
    pull(300); await flush()
    expect([under(), title(), sheet().style.translate, $('.creak')]).toEqual([false, '御神签', '0 -48.0px', null])
    await release(300)
    expect([under(), title(), closed.mock.calls.length]).toEqual([false, '御神签', 0])
  })
  it.each([['under', '底板背面', '.under'], ['plates', '印谱', '.plates'], ['toys', '小摆件', '.shelf']] as const)('从别处直达 %s，看过就清掉；退回来是平常的抽屉', async (view, name, inside) => {
    const ui = await open(view)
    expect([title(), $(inside) !== null, ui.drawerView]).toEqual([name, true, ''])
    $('.back')!.click(); await settle()
    expect([title(), $(inside)]).toEqual(['桌子的抽屉', null])
    if (view !== 'under') expect(document.activeElement).toBe($(`[data-nook="${view}"]`))
  })
  it('抽屉已经开着，再从快捷面板点名看哪一处：直接翻过去，不留到下一次', async () => {
    const ui = await open()
    expect(title()).toBe('桌子的抽屉')
    ui.drawerView = 'plates'; await settle()
    expect([title(), ui.drawerView]).toEqual(['印谱', ''])
    ui.drawerView = 'under'; await settle()
    expect([title(), ui.drawerView]).toEqual(['底板背面', ''])
  })
  it('桌底有输入框：Tab 从头转到尾都不出去，焦点在输入框里按 Esc 也能关', async () => {
    await open('under')
    const first = $('.back')!, input = $<HTMLInputElement>('.under input')!
    first.focus()
    expect((await key(first, 'Tab', { shiftKey: true })).defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(lip())
    expect((await key(lip(), 'Tab')).defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(first)
    input.focus()
    expect((await key(input, 'Tab')).defaultPrevented).toBe(false)
    // 输入法选词时按 Esc 是取消选词
    await key(input, 'Escape', { isComposing: true })
    vi.advanceTimersByTime(1000); await settle()
    expect(closed).not.toHaveBeenCalled()
    await key(input, 'Escape')
    vi.advanceTimersByTime(1000); await settle()
    expect(closed).toHaveBeenCalledTimes(1)
  })
  it('手机上翻过去再歪手机，桌底不跟着滚、不要帧', async () => {
    m.coarse = true
    vi.stubGlobal('DeviceOrientationEvent', class extends Event {})
    await open()
    vi.advanceTimersByTime(12_000)
    pull(540); await settle(); await release(540)
    const ask = vi.spyOn(globalThis, 'requestAnimationFrame')
    vi.advanceTimersByTime(1000); ask.mockClear()
    for (const gamma of [0, 40]) dispatchEvent(Object.assign(new Event('deviceorientation'), { beta: 40, gamma }))
    expect(ask).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
})

describe('印谱', () => {
  const stamp = (id: string, over: Partial<Stamped> = {}): Stamped => ({ id, text: '方桌', seed: 1, ink: 0.8, white: false, scene: 'win', ref: '', day: '丙午年 甲子日', at: 1, on: '卡坦岛', ...over })
  const shelf = async () => mount((await import('../../src/components/table/BookplateShelf.vue')).default)
  const pad = () => $('.pad')!
  const press = async () => { point('pointerdown', 60, pad()); vi.advanceTimersByTime(400); point('pointerup', 60, pad()); vi.advanceTimersByTime(400); await flush() }
  it('盖过的都列着；同名的场合只写一遍', async () => {
    keepStamp(stamp('a')); keepStamp(stamp('b', { scene: 'bookplate', on: '藏书票' })); keepStamp(stamp('c', { scene: 'checkin', on: '' })); keepStamp(stamp('d', { scene: '以后新加的' as never, on: '' }))
    await shelf()
    expect($$('.plates li').map((l) => [l.querySelector('b')!.textContent, ...[...l.querySelectorAll('small')].map((s) => s.textContent)])).toEqual([
      ['盖章', '丙午年 甲子日'], ['美食打卡', '丙午年 甲子日'], ['藏书票', '丙午年 甲子日'], ['卡坦岛', '赢下的一局', '丙午年 甲子日'],
    ])
  })
  it('盖一张藏书票收进印谱；换张纸接着盖；换个样式就是新的一张', async () => {
    await shelf()
    await type($('input')!, '小明藏书')
    await press()
    expect(stampHistory().map((s) => [s.text, s.scene, s.white])).toEqual([['小明藏书', 'bookplate', false]])
    expect([$$('.plates li').length, $<HTMLInputElement>('input')!.disabled]).toEqual([1, true])
    await press()
    expect(stampHistory()).toHaveLength(1)
    $('.mini-btn')!.click(); await flush()
    await press()
    expect(stampHistory()).toHaveLength(2)
    $$<HTMLButtonElement>('.make button').find((b) => b.textContent!.includes('白文'))!.click(); await flush()
    expect([$('.mini-btn'), $<HTMLInputElement>('input')!.disabled]).toEqual([null, false])
    await press()
    expect(stampHistory()[0]!.white).toBe(true)
  })
  it('揭掉一枚可以贴回来', async () => {
    keepStamp(stamp('a')); keepStamp(stamp('b'))
    await shelf()
    $('.plates li button')!.click(); await flush()
    expect([stampHistory().map((s) => s.id), $$('.plates li').length]).toEqual([['a'], 1])
    const { runToastAction, toastState } = await import('../../src/composables/useToast')
    runToastAction(toastState.list.at(-1)!); await flush()
    expect([stampHistory().length, $$('.plates li').length]).toEqual([2, 2])
  })
})

describe('摆件架', () => {
  it('摆到桌角、再点收回；木鱼摆在首页，和桌角那件互不相干；天气换了就记住', async () => {
    const life = await import('../../src/components/desk/deskLife')
    life.putFish('drawer'); life.putOut(null); life.setWeather('auto')
    await mount((await import('../../src/components/table/OrnamentShelf.vue')).default)
    const items = () => $$('.shelf li button'), on = () => items().map((b) => b.getAttribute('aria-pressed'))
    expect(on()).toEqual(['false', 'false', 'false', 'false'])
    items()[1]!.click(); await flush()
    expect([life.ornament.value, on()]).toEqual(['pinwheel', ['false', 'true', 'false', 'false']])
    items()[2]!.click(); await flush()
    expect([life.ornament.value, life.fishOnLedge.value, on()]).toEqual(['pinwheel', true, ['false', 'true', 'true', 'false']])
    items()[2]!.click(); await flush()
    expect([life.fishOnLedge.value, on()]).toEqual([false, ['false', 'true', 'false', 'false']])
    items()[1]!.click(); await flush()
    expect(life.ornament.value).toBeNull()
    $$<HTMLButtonElement>('.shelf section button').find((b) => b.textContent!.includes('雨痕'))!.click(); await flush()
    expect([life.weatherPref.value, localStorage.getItem('fz_weather')]).toEqual(['rain', '"rain"'])
  })
})
