// @vitest-environment jsdom
/** 纸上的手感：朱砂印每枚不同又能原样重画、金箔刮开就一直开着、折角、剪报只能往前剪、黑金票根与碰杯小戳；外加样式不串门。 */
import { readFileSync } from 'node:fs'
import { compile } from 'tailwindcss'
import { compileStyle, parse } from 'vue/compiler-sfc'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, reactive, type App, type Component } from 'vue'
import type { Ticket } from '../../src/api/games'
import { carveSeal, CHARGE_MS, dropStamp, ganzhi, holesOf, INK_MIN, inkOf, keepStamp, sealText, stampHistory, stampOn, tiltOf, type Stamped } from '../../src/utils/cinnabar'
import { layClipping, MARGIN, ragged, track, wrapText } from '../../src/utils/clipping'
import { cheeredAt, keepCheer } from '../../src/utils/cheers'
import { Coverage, markScratched, REVEAL, wasScratched } from '../../src/utils/scratched'

const m = vi.hoisted(() => {
  const none = (..._: unknown[]) => {}, state = { calm: false, play: none, act: none, save: none }
  Object.assign(globalThis, { matchMedia: (q: string) => ({ matches: q.includes('reduced-motion') && state.calm, addEventListener: () => {}, removeEventListener: () => {} }) })
  return state
})
const play = vi.fn(), act = vi.fn(), save = vi.fn()
Object.assign(m, { play, act, save })
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: (...a: unknown[]) => m.play(...a), vibrate: () => {} }))
vi.mock('../../src/composables/useAchievements', () => ({ trackAct: (...a: unknown[]) => m.act(...a) }))
vi.mock('../../src/api/gaokao', () => ({ saveBlob: (...a: unknown[]) => m.save(...a) }))

/** 画布假笔：每一笔都记下来，两次画得一不一样比记录就行 */
type Stroke = [string, ...unknown[]]
const inks = new WeakMap<HTMLCanvasElement, Stroke[]>()
const inkOn = (el: HTMLCanvasElement) => inks.get(el) ?? []
function pen(this: HTMLCanvasElement) {
  if (!inks.has(this)) inks.set(this, [])
  const log = inks.get(this)!, own: Record<string | symbol, unknown> = {}
  return new Proxy(own, {
    get: (t, k) => (k in t ? t[k] : k === 'measureText' ? (s: string) => ({ width: [...s].length * 20 }) : String(k).startsWith('create') ? () => ({ addColorStop() {} }) : (...a: unknown[]) => { log.push([String(k), ...a.map((x) => (x instanceof HTMLCanvasElement ? 'canvas' : x))]) }),
    set: (t, k, v) => { t[k] = v; log.push([`${String(k)}=`, typeof v === 'object' ? '渐变' : v]); return true },
  })
}
let app: App | null = null
const flush = async () => { for (let i = 0; i < 12; i++) { await Promise.resolve(); await nextTick() } }
const wait = async (ms: number) => { await vi.advanceTimersByTimeAsync(ms); await flush() }
async function mount(component: Component, props: Record<string, unknown> = {}) {
  app = createApp(defineComponent({ render: () => h(component, props) }))
  app.mount(document.body.appendChild(document.createElement('div')))
  await flush()
}
const drop = () => { app?.unmount(); app = null }
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)
const $$ = <T extends HTMLElement>(s: string) => [...document.querySelectorAll<T>(s)]
const button = (words: string) => $$<HTMLButtonElement>('button').find((b) => b.textContent!.includes(words))!
function point(type: string, x: number, y: number, el: EventTarget, init: PointerEventInit = {}) { const e = new PointerEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true, ...init }); Object.defineProperty(e, 'timeStamp', { value: performance.now() }); el.dispatchEvent(e) }
const key = (type: string, k: string, el: EventTarget, init: KeyboardEventInit = {}) => el.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true, ...init }))
const sounds = (name: string) => play.mock.calls.filter(([n]) => n === name).length

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers({ now: new Date(2026, 11, 24, 20) })
  localStorage.clear()
  m.calm = false
  for (const f of [play, act, save]) f.mockClear()
  HTMLCanvasElement.prototype.getContext = pen as never
  HTMLCanvasElement.prototype.toBlob = function (done: BlobCallback) { done(new Blob(['x'], { type: 'image/png' })) }
  Element.prototype.setPointerCapture = () => {}
  Element.prototype.animate = (() => ({ finished: Promise.resolve(), cancel() {} })) as never
  for (const [k, v] of [['clientWidth', 300], ['clientHeight', 120]] as const) Object.defineProperty(HTMLElement.prototype, k, { configurable: true, value: v })
  Element.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, width: 300, height: 120, right: 300, bottom: 120, toJSON: () => '' })
  vi.stubGlobal('Path2D', class { lineTo() {} closePath() {} })
})
afterEach(() => { drop(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); document.body.replaceChildren() })

const BAD: unknown[] = [null, [], 'x', 7, {}, [null, 3, 'a', {}, { id: 1 }, { kind: 'recipe' }, { game: 5 }]]

describe('朱砂印', () => {
  const draw = (seed: number, ink = 0.8, text = '方桌雅集', white = false) => JSON.stringify(inkOn(carveSeal({ text, seed, ink, white })!))
  it('同一个种子重画一模一样，换个种子就是另一枚', () => {
    expect(draw(42)).toBe(draw(42))
    expect(draw(42)).not.toBe(draw(43))
    const tilts = Array.from({ length: 200 }, (_, i) => tiltOf(i * 7919))
    expect(tiltOf(42)).toBe(tiltOf(42))
    expect(Math.max(...tilts.map(Math.abs))).toBeLessThanOrEqual(4.5)
    expect(new Set(tilts).size).toBeGreaterThan(190)
  })
  it('按得越久印泥越饱、飞白越少；最短最长都有边', () => {
    expect([inkOf(-50), inkOf(0), inkOf(CHARGE_MS), inkOf(9e9)]).toEqual([INK_MIN, INK_MIN, 1, 1])
    const holes = [0, 200, 500, 900].map((t) => holesOf(inkOf(t)))
    expect(holes).toEqual([...holes].sort((a, b) => b - a))
    expect(holes[0]! / holes[3]!).toBeGreaterThan(3)
    expect(holes[3]).toBeGreaterThan(0)
    // 画出来的小孔数量真的跟着少
    const dug = (ink: number) => inkOn(carveSeal({ text: '定稿', seed: 1, ink, white: false })!).filter(([k]) => k === 'ellipse').length
    expect(dug(INK_MIN)).toBeGreaterThan(dug(1) * 3)
  })
  it.each([['定稿', '定稿'], ['胜一局', '胜一局'], ['方桌雅集', '方桌雅集'], ['', '方桌'], ['  \n', '方桌'], ['方', '方印'], ['方桌雅集社', '方桌雅集'], ['方 桌', '方桌'], ['𠮷𠮷', '𠮷𠮷'], ['🍜', '🍜印'], ['a', 'a印']])('印文 %j 刻成「%s」，每个字都画上去', (raw, carved) => {
    expect(sealText(raw)).toBe(carved)
    for (const white of [true, false]) {
      const strokes = inkOn(carveSeal({ text: raw, seed: 3, ink: 0.7, white })!)
      expect(strokes.filter(([k]) => k === 'fillText').map(([, ch]) => ch).join('')).toBe(carved)
      expect(strokes.flat().some((v) => Number.isNaN(v) || v === undefined)).toBe(false)
    }
  })
  it('画不了画布时不出错', () => {
    HTMLCanvasElement.prototype.getContext = (() => null) as never
    expect(carveSeal({ text: '方桌', seed: 1, ink: 1, white: false })).toBeNull()
  })
  it('干支：日柱对得上，年柱从正月初一起换', () => {
    expect(ganzhi(new Date(2000, 0, 1))).toBe('己卯年 戊午日')
    expect(ganzhi(new Date(1970, 0, 1))).toBe('己酉年 辛巳日')
    // 2026 年春节是 2 月 17 日
    expect(ganzhi(new Date(2026, 1, 16)).slice(0, 3)).toBe('乙巳年')
    expect(ganzhi(new Date(2026, 1, 17)).slice(0, 3)).toBe('丙午年')
    expect(ganzhi(new Date(2026, 11, 24, 23, 59))).toBe(ganzhi(new Date(2026, 11, 24, 0, 1)))
    // 六十天一轮
    expect(ganzhi(new Date(2026, 4, 1)).slice(4)).toBe(ganzhi(new Date(2026, 5, 30)).slice(4))
  })
  it('浏览器不认农历时年柱按立春估，不出错', () => {
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function () { throw new RangeError('没有') } as never)
    expect(ganzhi(new Date(2026, 5, 1)).slice(0, 3)).toBe('丙午年')
    expect(ganzhi(new Date(2026, 0, 20)).slice(0, 3)).toBe('乙巳年')
  })
  const stamp = (id: string, over: Partial<Stamped> = {}): Stamped => ({ id, text: '方桌', seed: 1, ink: 0.8, white: false, scene: 'win', ref: '', day: '', at: 1, on: '', ...over })
  it('同一样东西重盖只留最新一枚，藏书票各留各的，最多 24 枚；定稿印另留名额，不会被挤掉', () => {
    keepStamp(stamp('a', { scene: 'volunteer', ref: '3:x' }))
    keepStamp(stamp('b', { scene: 'volunteer', ref: '3:x' }))
    keepStamp(stamp('c', { scene: 'win', ref: '3:x' }))
    expect(stampHistory().map((s) => s.id)).toEqual(['c', 'b'])
    expect([stampOn('volunteer', '3:x')?.id, stampOn('volunteer', '4:x')]).toEqual(['b', null])
    for (let i = 0; i < 40; i++) keepStamp(stamp(`p${i}`, { scene: 'bookplate' }))
    expect([stampHistory().filter((s) => s.scene !== 'volunteer').length, stampHistory()[0]!.id]).toEqual([24, 'p39'])
    expect(stampOn('volunteer', '3:x')?.id).toBe('b')
    for (let i = 0; i < 20; i++) keepStamp(stamp(`v${i}`, { scene: 'volunteer', ref: `表${i}` }))
    expect(stampHistory().filter((s) => s.scene === 'volunteer')).toHaveLength(12)
    keepStamp(stamp('p39', { scene: 'bookplate' }))
    dropStamp('p39')
    expect(stampHistory().some((s) => s.id === 'p39')).toBe(false)
  })
  it('历史存坏了当没有；缺了几样也画得出来', () => {
    for (const bad of BAD) { localStorage.setItem('fz_stamp_history', JSON.stringify(bad)); expect(stampHistory()).toEqual([]) }
    localStorage.setItem('fz_stamp_history', '{坏的')
    expect(stampHistory()).toEqual([])
    localStorage.setItem('fz_stamp_history', JSON.stringify([{ id: 'x', text: '', seed: 5, scene: 'win', ink: 'a' }]))
    expect(stampHistory()[0]).toMatchObject({ text: '方桌', ink: 0.8, white: false, ref: '', on: '' })
  })
})

describe('蓄力盖章', () => {
  const stamped = vi.fn()
  const pad = () => $('.pad')!
  async function open(props: Record<string, unknown> = {}) { stamped.mockReset(); await mount((await import('../../src/components/desk/CinnabarStamp.vue')).default, { text: '定稿', scene: 'volunteer', refId: '1', onStamped: stamped, ...props }) }
  const kept = () => stampHistory().length
  it('按住蓄力，松手落一枚：越久越饱，记进历史和桌底统计', async () => {
    await open()
    point('pointerdown', 150, 60, pad()); await wait(1000)
    expect([pad().className.includes('charge'), kept()]).toEqual([true, 0])
    point('pointerup', 150, 60, pad()); await wait(400)
    expect(stamped).toHaveBeenCalledTimes(1)
    expect(stamped.mock.calls[0]![0]).toMatchObject({ text: '定稿', ink: 1, scene: 'volunteer', ref: '1' })
    expect([kept(), sounds('seal'), JSON.parse(localStorage.getItem('fz_under_desk')!).stamps]).toEqual([1, 1, 1])
    expect(pad().getAttribute('aria-label')).toContain('已经盖上')
    // 盖好就不能再盖
    point('pointerdown', 150, 60, pad()); await wait(1000); point('pointerup', 150, 60, pad()); await wait(400)
    key('keydown', 'Enter', pad()); key('keyup', 'Enter', pad()); await wait(400)
    expect([stamped.mock.calls.length, vi.getTimerCount()]).toEqual([1, 0])
  })
  it('点一下很快松手也有一枚，只是印泥少', async () => {
    await open()
    point('pointerdown', 5, 5, pad()); await wait(30); point('pointerup', 5, 5, pad()); await wait(400)
    expect(stamped.mock.calls[0]![0].ink).toBeLessThan(0.52)
  })
  it.each([['pointercancel', () => point('pointercancel', 0, 0, pad())], ['失焦', () => { pad().dispatchEvent(new FocusEvent('blur')) }]] as Array<[string, () => void]>)('蓄力到一半%s：不算，也不会卡住', async (_, stop) => {
    await open()
    point('pointerdown', 150, 60, pad()); await wait(300)
    stop(); await flush()
    expect(pad().className).not.toContain('charge')
    point('pointerup', 150, 60, pad()); await wait(400)
    expect([stamped.mock.calls.length, vi.getTimerCount()]).toEqual([0, 0])
    point('pointerdown', 150, 60, pad()); await wait(300); point('pointerup', 150, 60, pad()); await wait(400)
    expect(stamped).toHaveBeenCalledTimes(1)
  })
  it('键盘：按住不放的重复按键只算一次；从别处按着回车过来的不算', async () => {
    await open()
    key('keydown', 'Enter', pad(), { repeat: true }); key('keyup', 'Enter', pad()); await wait(400)
    expect(stamped).not.toHaveBeenCalled()
    key('keydown', ' ', pad())
    for (let i = 0; i < 20; i++) { await wait(40); key('keydown', ' ', pad(), { repeat: true }) }
    key('keyup', ' ', pad()); await wait(20); key('keydown', ' ', pad()); key('keyup', ' ', pad()); await wait(400)
    expect(stamped).toHaveBeenCalledTimes(1)
  })
  it('手和键盘一起按，也只有一枚；右键不算', async () => {
    await open()
    point('pointerdown', 150, 60, pad(), { button: 2 }); await wait(100)
    expect(pad().className).not.toContain('charge')
    point('pointerdown', 150, 60, pad()); key('keydown', 'Enter', pad()); await wait(200)
    key('keyup', 'Enter', pad()); point('pointerup', 150, 60, pad()); await wait(400)
    expect(stamped).toHaveBeenCalledTimes(1)
  })
  it('落下去之前就关了弹窗：不记，也不留定时器', async () => {
    await open()
    point('pointerdown', 150, 60, pad()); await wait(300); point('pointerup', 150, 60, pad())
    drop()
    await wait(400)
    expect([stamped.mock.calls.length, kept(), vi.getTimerCount()]).toEqual([0, 0, 0])
  })
  it('按着挪开一段就是反悔；浏览器接手滚动也不算数；之后还能好好盖', async () => {
    await open()
    point('pointerdown', 150, 60, pad()); await wait(200); point('pointermove', 150, 10, pad()); point('pointerup', 150, 10, pad()); await wait(400)
    point('pointerdown', 150, 60, pad()); await wait(200); point('pointercancel', 150, 60, pad()); point('pointerup', 150, 60, pad()); await wait(400)
    expect(stamped).not.toHaveBeenCalled()
    point('pointerdown', 150, 60, pad()); await wait(200); point('pointermove', 156, 64, pad()); point('pointerup', 156, 64, pad()); await wait(400)
    expect(stamped).toHaveBeenCalledTimes(1)
  })
  it('语音控制只发来一个点击，也盖得上，只盖一枚', async () => {
    await open()
    pad().click(); pad().click(); await wait(400)
    expect(stamped).toHaveBeenCalledTimes(1)
  })
  it('减弱动效：点一下就盖好，印泥是满的；手指按下去滑走不算', async () => {
    m.calm = true
    await open()
    point('pointerdown', 150, 60, pad()); point('pointercancel', 150, 60, pad())
    expect(stamped).not.toHaveBeenCalled()
    point('pointerdown', 150, 60, pad()); point('pointerup', 150, 60, pad())
    expect(stamped.mock.calls[0]![0].ink).toBe(1)
    await wait(400)
    expect(stamped).toHaveBeenCalledTimes(1)
  })
  it('之前盖过的直接显示；存不了也照样盖得上', async () => {
    const done: Stamped = { id: 'old', text: '定稿', seed: 9, ink: 0.9, white: false, scene: 'volunteer', ref: '1', day: '丙午年 甲子日', at: 1, on: '' }
    await open({ done })
    point('pointerdown', 150, 60, pad()); await wait(200); point('pointerup', 150, 60, pad()); await wait(400)
    expect(stamped).not.toHaveBeenCalled()
    expect(inkOn($<HTMLCanvasElement>('.ink')!).some(([k, text]) => k === 'fillText' && text === '丙午年 甲子日')).toBe(true)
    drop()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('满了') })
    await open()
    point('pointerdown', 150, 60, pad()); await wait(200); point('pointerup', 150, 60, pad()); await wait(400)
    expect(stamped).toHaveBeenCalledTimes(1)
  })
})

describe('刮了多少', () => {
  it('只算笔刷盖住的；来回刮同一处不重复算；刮满是一', () => {
    const c = new Coverage(300, 120)
    expect(c.ratio).toBe(0)
    c.rub(150, 60)
    const once = c.ratio
    expect(once).toBeGreaterThan(0)
    for (let i = 0; i < 50; i++) c.rub(150, 60)
    c.rub(-500, -500)
    expect(c.ratio).toBe(once)
    for (let x = 0; x <= 300; x += 6) for (let y = 0; y <= 120; y += 6) c.rub(x, y)
    expect(c.ratio).toBe(1)
  })
  it('刮开过的记三十处，坏数据当没有', () => {
    for (let i = 0; i < 35; i++) markScratched(`k${i}`)
    markScratched('k34')
    expect([wasScratched('k34'), wasScratched('k5'), wasScratched('k4')]).toEqual([true, true, false])
    for (const bad of BAD) { localStorage.setItem('fz_scratched', JSON.stringify(bad)); expect(wasScratched('k34')).toBe(false) }
  })
})

describe('刮刮乐金箔', () => {
  const revealed = vi.fn(), props = reactive({ mark: 'wordle:1:口味' })
  const foil = () => $<HTMLCanvasElement>('.scratch canvas'), secret = () => $('.secret')!
  async function open() { revealed.mockReset(); const Foil = (await import('../../src/components/desk/ScratchFoil.vue')).default; await mount(defineComponent({ render: () => h(Foil, { mark: props.mark, onRevealed: revealed }, { default: () => '微辣' }) })) }
  /** 从上到下一道一道横着刮 */
  async function scrape(rows: number) {
    for (let r = 0; r < rows; r++) {
      const y = 12 + r * 24, at = (type: string, x: number) => { if (foil()) point(type, x, y, foil()!) }
      at('pointerdown', 0)
      for (let x = 0; x <= 300; x += 30) { vi.advanceTimersByTime(30); at('pointermove', x) }
      at('pointerup', 300)
    }
    await flush()
  }
  beforeEach(() => { props.mark = 'wordle:1:口味' })
  it('读屏、语音控制只会点一下：直接揭开；手指点一下不算', async () => {
    await open()
    foil()!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    await flush()
    expect(revealed).not.toHaveBeenCalled()
    foil()!.click()
    await wait(600)
    expect([revealed.mock.calls.length, foil()]).toEqual([1, null])
  })
  it('没刮够不揭；刮过 45% 自己掉光，只报一次，底下的字读屏才念得到', async () => {
    await open()
    expect(secret().getAttribute('aria-hidden')).toBe('true')
    await scrape(1)
    expect([revealed.mock.calls.length, foil() !== null, wasScratched(props.mark)]).toEqual([0, true, false])
    await scrape(4)
    expect(revealed).toHaveBeenCalledTimes(1)
    expect(secret().hasAttribute('aria-hidden')).toBe(false)
    await wait(600)
    expect([foil(), revealed.mock.calls.length, act.mock.calls, sounds('pop')]).toEqual([null, 1, [['scratch']], 1])
    expect(REVEAL).toBe(0.45)
  })
  it('揭开后画布没了，焦点交给外层：弹窗照样收得到 Esc', async () => {
    await open()
    foil()!.focus()
    foil()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    await wait(600)
    expect(foil()).toBeNull()
    expect(document.activeElement).toBe($('.scratch'))
  })
  it('只是指针路过、没按下去，不算刮', async () => {
    await open()
    for (let x = 0; x < 300; x += 10) for (let y = 0; y < 120; y += 20) point('pointermove', x, y, foil()!)
    await wait(200)
    expect(revealed).not.toHaveBeenCalled()
  })
  it('刮开过再打开直接看得见；换一条又盖上', async () => {
    markScratched(props.mark)
    await open()
    expect([foil(), secret().hasAttribute('aria-hidden')]).toEqual([null, false])
    props.mark = 'wordle:1:做法'
    await flush()
    expect([foil() !== null, secret().getAttribute('aria-hidden')]).toEqual([true, 'true'])
    expect(inkOn(foil()!).some(([k]) => k === 'fillRect')).toBe(true)
  })
  it('刮到一半换成另一条：重新盖满，刮过的不带过去', async () => {
    await open()
    const laid = () => inkOn(foil()!).filter(([k]) => k === 'fillRect').length, before = laid()
    await scrape(1)
    expect([laid(), revealed.mock.calls.length]).toEqual([before, 0])
    props.mark = 'wordle:1:做法'
    await flush()
    expect(laid()).toBeGreaterThan(before)
    // 新的一层在别处刮一道：和刚才那道加起来就过线了，各算各的才对
    point('pointerdown', 0, 94, foil()!)
    for (let x = 0; x <= 300; x += 15) { vi.advanceTimersByTime(30); point('pointermove', x, 94, foil()!) }
    point('pointerup', 300, 94, foil()!)
    expect(revealed).not.toHaveBeenCalled()
  })
  it.each(['Enter', ' '])('键盘按 %j 揭开', async (k) => {
    await open()
    expect([foil()!.getAttribute('role'), foil()!.tabIndex]).toEqual(['button', 0])
    key('keydown', k, foil()!); key('keydown', k, foil()!)
    await wait(600)
    expect([foil(), revealed.mock.calls.length]).toEqual([null, 1])
  })
  it('减弱动效时不盖；卸载后不留定时器', async () => {
    m.calm = true
    await open()
    expect(foil()).toBeNull()
    drop()
    m.calm = false
    await open()
    key('keydown', 'Enter', foil()!)
    drop()
    await wait(700)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('折纸角', () => {
  it('折下、抚平都记在本机；同一样东西在别处跟着折；不会带动卡片的点击', async () => {
    const DogEar = (await import('../../src/components/desk/DogEar.vue')).default, tapped = vi.fn()
    await mount(defineComponent({ render: () => h('article', { onClick: tapped }, [h(DogEar, { kind: 'recipe', id: 12, name: '葱油拌面' }), h(DogEar, { kind: 'recipe', id: '12', name: '葱油拌面' }), h(DogEar, { kind: 'ticket', id: 12, name: '卡坦岛' })]) }))
    const ears = () => $$('.dog-ear').map((e) => e.getAttribute('aria-pressed')), stored = () => JSON.parse(localStorage.getItem('fz_dog_ears')!)
    $('.dog-ear')!.click(); await flush()
    expect(ears()).toEqual(['true', 'true', 'false'])
    expect(stored()).toEqual([{ kind: 'recipe', id: '12', name: '葱油拌面' }])
    $$('.dog-ear')[1]!.click(); await flush()
    expect([ears(), stored(), tapped.mock.calls.length, sounds('fold')]).toEqual([['false', 'false', 'false'], [], 0, 2])
  })
  it('坏数据当没有；另一个标签页折了这边也跟着；存不了也能折', async () => {
    for (const bad of [...BAD, [{ kind: 'recipe', id: null }], [{ kind: 'recipe', id: {} }], [{ kind: '别的', id: 1 }]]) {
      vi.resetModules()
      localStorage.setItem('fz_dog_ears', JSON.stringify(bad))
      expect((await import('../../src/utils/dogEars')).earsOf('recipe').value, JSON.stringify(bad)).toEqual([])
    }
    const { earsOf, foldEar, isFolded } = await import('../../src/utils/dogEars')
    localStorage.setItem('fz_dog_ears', JSON.stringify([{ kind: 'recipe', id: 5, name: '番茄炒蛋' }]))
    window.dispatchEvent(new StorageEvent('storage', { key: 'fz_dog_ears' }))
    expect([isFolded('recipe', 5), earsOf('recipe').value.map((e) => e.name)]).toEqual([true, ['番茄炒蛋']])
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('满了') })
    expect([foldEar('school', 'x'), isFolded('school', 'x'), foldEar('school', 'x')]).toEqual([true, true, false])
  })
})

describe('剪刀走的路', () => {
  const w = 500, tall = 300, road = track(w, tall)
  it('顺时针一圈，四个角都对', () => {
    expect(road.long).toBe(1600)
    expect([0, 250, 500, 800, 1300, 1600, 9999, -5].map((d) => { const p = road.at(d); return [p.x, p.y] })).toEqual([[0, 0], [250, 0], [500, 0], [500, 300], [0, 300], [0, 0], [0, 0], [0, 0]])
  })
  it('跟着手往前走，拐角也拐得过去；往回拖不动；离太远不跟；够不到对边', () => {
    expect(road.follow(100, 160, 8)).toBe(160)
    expect(road.follow(100, 40, 0)).toBe(100)
    expect(road.follow(100, 150, 200)).toBe(100)
    expect(Math.abs(road.follow(480, 505, 40) - 540)).toBeLessThanOrEqual(2)
    expect(road.follow(100, 100, 300)).toBe(100)
    let back = 0, leap = 0
    for (let from = 0; from < road.long; from += 37) for (const [x, y] of [[250, 150], [0, 290], [500, 5], [10, 10]] as const) { const to = road.follow(from, x, y); if (to < from) back++; if (to - from > 90) leap++ }
    expect([back, leap]).toEqual([0, 0])
  })
  it('毛边只在纸边上下错一点，剪到哪儿画到哪儿，同一个种子前半段不会变', () => {
    const all = ragged(w, tall, 7), half = ragged(w, tall, 7, 0, 400)
    expect(half).toEqual(all.slice(0, half.length))
    expect(Math.max(...all.map(([x, y]) => Math.min(Math.abs(x), Math.abs(x - w), Math.abs(y), Math.abs(y - tall))))).toBeLessThanOrEqual(2.01)
  })
})

describe('剪报排版', () => {
  const measure = (s: string) => [...s].length * 20
  it('折行不丢字；超过行数才省略；放不下一个字的宽度也不会卡住', () => {
    const text = '小葱只取葱绿慢炸至焦香，拌入老抽、生抽与一勺猪油 🍜𠮷 再撒点白芝麻'
    const lines = wrapText(text, 160, measure)
    expect(lines.join('').replace(/\s/g, '')).toBe(text.replace(/\s/g, ''))
    expect(lines.every((l) => measure(l) <= 160 || (measure(l) <= 180 && /[，。、！？]$/.test(l)))).toBe(true)
    const cut = wrapText(text, 160, measure, 2)
    expect([cut.length, cut[1]!.endsWith('…'), measure(cut[1]!) <= 160]).toEqual([2, true, true])
    expect(wrapText('一二三', 60, measure, 1)).toEqual(['一二三'])
    expect(wrapText('', 60, measure)).toEqual([])
    // 标点不落在行首，最多挂一个在外面，再多就照常折行
    expect(wrapText('一二三，四五六。', 60, measure)).toEqual(['一二三，', '四五六。'])
    expect(wrapText('一二三。。。。。。', 60, measure)).toEqual(['一二三。', '。。。。', '。'])
    expect(wrapText('一二三', 5, measure).join('')).toBe('一二三')
  })
  const lay = (over: object = {}) => layClipping({ kicker: '方桌手账刊', title: '桌边人物', lines: ['第一行', '第二行'], foot: '剪自「方桌」', ...over })
  const words = (el: HTMLCanvasElement) => inkOn(el).filter(([k]) => k === 'fillText').map(([, t]) => String(t))
  it('没有图、图取不到、图一直不来：文字照样排好', async () => {
    const plain = await lay()
    expect(words(plain)).toEqual(expect.arrayContaining(['方桌手账刊', '桌边人物', '第一行', '第二行', '剪自「方桌」']))
    HTMLImageElement.prototype.decode = () => Promise.reject(new Error('跨域'))
    expect((await lay({ photo: 'https://别处/a.jpg' })).height).toBe(plain.height)
    HTMLImageElement.prototype.decode = () => new Promise(() => {})
    const late = lay({ photo: '/a.jpg' })
    await wait(6100)
    expect((await late).height).toBe(plain.height)
  })
  it('有图就画进去，纸跟着变高', async () => {
    HTMLImageElement.prototype.decode = () => Promise.resolve()
    for (const [k, v] of [['naturalWidth', 800], ['naturalHeight', 600]] as const) Object.defineProperty(HTMLImageElement.prototype, k, { configurable: true, value: v })
    const plain = await lay(), shot = await lay({ photo: '/a.jpg' })
    expect(shot.height).toBeGreaterThan(plain.height + 200)
    expect(inkOn(shot).some(([k]) => k === 'drawImage')).toBe(true)
  })
  it('步骤太多放不下时，末尾说一声后面还有，不是悄悄截断', async () => {
    const long = words(await lay({ lines: Array.from({ length: 40 }, (_, i) => `${i + 1}. 第${i + 1}步`) }))
    expect(long).toContain('1. 第1步')
    expect(long).not.toContain('40. 第40步')
    expect(long.some((t) => t.includes('后面还有'))).toBe(true)
    expect(words(await lay()).some((t) => t.includes('后面还有'))).toBe(false)
  })
  it('画不了画布时说得明白', async () => {
    HTMLCanvasElement.prototype.getContext = (() => null) as never
    await expect(lay()).rejects.toThrow('剪报没有排出来')
  })
})

describe('剪报', () => {
  async function open() {
    await mount((await import('../../src/components/desk/PaperClipper.vue')).default, { clipping: { kicker: '方桌', title: '标题', lines: ['一行'], foot: '落款' }, name: '方桌剪报' })
    await flush()
    const sheet = $<HTMLCanvasElement>('.clip-sheet canvas')!
    // 屏幕上缩成一半
    $('.clip-paper')!.getBoundingClientRect = () => ({ left: 0, top: 0, width: sheet.width / 2, height: sheet.height / 2 }) as DOMRect
    return { w: sheet.width - MARGIN * 2, tall: sheet.height - MARGIN * 2 }
  }
  const scissors = () => $('.scissors')!, state = () => $('.clip-foot p')!.textContent!, cut = () => Number(scissors().getAttribute('aria-valuenow'))
  const to = (x: number, y: number) => { if (scissors()) point('pointermove', (x + MARGIN) / 2, (y + MARGIN) / 2, scissors()) }
  it('拖一圈才算剪好，只响一次；中途松手接着剪；存成图', async () => {
    const { w, tall } = await open(), road = track(w, tall)
    expect(state()).toContain('沿虚线')
    point('pointerdown', 0, 0, scissors())
    for (let d = 0; d <= road.long * 0.6; d += 30) { const p = road.at(d); to(p.x, p.y) }
    point('pointerup', 0, 0, scissors()); await flush()
    const half = cut()
    expect(Math.abs(half - 59)).toBeLessThanOrEqual(2)
    // 松了手再移动不算
    const far = road.at(road.long * 0.62); to(far.x, far.y); await flush()
    expect(cut()).toBe(half)
    point('pointerdown', 0, 0, scissors())
    for (let d = road.long * 0.58; d <= road.long; d += 30) { const p = road.at(d); to(p.x, p.y) }
    const end = road.at(road.long); to(end.x, end.y); to(end.x, end.y)
    await flush()
    expect([state(), scissors(), sounds('pop'), act.mock.calls]).toEqual(['剪好啦，已经贴上和纸胶带', null, 1, [['clip']]])
    expect(sounds('snip')).toBeGreaterThan(20)
    expect($('.clip-sheet')!.style.clipPath).toContain('polygon')
    button('保存剪报').click()
    await flush()
    expect(save).toHaveBeenCalledWith(expect.any(Blob), '方桌剪报.png')
  })
  it('抄近路：从上边直接拖到下边、拖回起点，都剪不完', async () => {
    const { w, tall } = await open()
    point('pointerdown', 0, 0, scissors())
    for (const [x, y] of [[w / 2, 0], [w / 2, tall], [0, tall], [0, 0], [0, 10]] as const) to(x, y)
    await flush()
    expect([scissors() !== null, sounds('pop'), cut() < 20]).toEqual([true, 0, true])
  })
  it('帮我剪完：自己走完一圈后停下；半路接手就听手的；关掉不留帧', async () => {
    await open()
    button('帮我剪完').click()
    await wait(400)
    const half = cut()
    expect(half).toBeGreaterThan(5)
    point('pointerdown', 0, 0, scissors()); await wait(500)
    expect(cut()).toBe(half)
    point('pointerup', 0, 0, scissors())
    button('帮我剪完').click(); await wait(2500)
    expect([scissors(), sounds('pop'), vi.getTimerCount()]).toEqual([null, 1, 0])
    drop()
    await open()
    button('帮我剪完').click(); await wait(100); drop()
    expect(vi.getTimerCount()).toBe(0)
  })
  it('剪完后焦点落在保存上，弹窗收得到 Esc；读屏只播一句剪好啦，不念进度', async () => {
    await open()
    scissors().focus()
    button('帮我剪完').click(); await wait(2500)
    expect(document.activeElement).toBe(button('保存剪报'))
    expect([$('[role="status"]')!.textContent, $('.clip-foot p')!.hasAttribute('aria-live')]).toEqual(['剪好啦', false])
  })
  it('键盘往前剪；减弱动效一步剪完', async () => {
    await open()
    key('keydown', 'ArrowLeft', scissors()); await flush()
    expect(cut()).toBe(0)
    for (let i = 0; i < 100 && scissors(); i++) { key('keydown', 'ArrowRight', scissors()); await flush() }
    expect([scissors(), sounds('pop')]).toEqual([null, 1])
    drop(); play.mockClear()
    m.calm = true
    await open()
    button('帮我剪完').click(); await flush()
    expect([scissors(), sounds('pop')]).toEqual([null, 1])
  })
})

describe('黑金票根和碰杯戳', () => {
  const ticket = (over: Partial<Ticket> = {}): Ticket => ({ id: 1, game: 'catan', won: true, score: 10, players: ['阿花'], mvp: true, at: '2026-12-24T19:59:30', ...over })
  const stub = async (over: Partial<Ticket> = {}) => { drop(); document.body.replaceChildren(); await mount((await import('../../src/components/table/TicketStub.vue')).default, { ticket: ticket(over) }); return { gold: $('.prized') !== null && $('.foil') !== null, cheers: $('.cheered') !== null, ear: $('.dog-ear') !== null } }
  it('赢了又是 MVP 才烫金；没有输赢的不烫；都能折角', async () => {
    expect(await stub()).toEqual({ gold: true, cheers: false, ear: true })
    expect((await stub({ mvp: false })).gold).toBe(false)
    expect((await stub({ won: false })).gold).toBe(false)
    expect((await stub({ game: 'watch' })).gold).toBe(false)
  })
  it('同一款游戏、差不多同一时刻碰过杯才盖戳', async () => {
    const at = new Date(2026, 11, 24, 20).getTime()
    keepCheer('catan', at)
    expect((await stub()).cheers).toBe(true)
    expect((await stub({ game: 'uno' })).cheers).toBe(false)
    expect((await stub({ at: '2026-12-24T18:00:00' })).cheers).toBe(false)
    expect((await stub({ at: '坏的' })).cheers).toBe(false)
    for (let i = 0; i < 80; i++) keepCheer('uno', at - i * 600_000)
    expect(JSON.parse(localStorage.getItem('fz_cheers')!)).toHaveLength(60)
    for (const bad of BAD) { localStorage.setItem('fz_cheers', JSON.stringify(bad)); expect(cheeredAt('catan', '2026-12-24T20:00:00')).toBe(false) }
  })
  it('箔光：跟着光标流转，离开归位；滚出屏幕、卸载后都不听了；减弱动效不动', async () => {
    let tell!: (e: Array<{ isIntersecting: boolean }>) => void
    vi.stubGlobal('IntersectionObserver', class { constructor(f: typeof tell) { tell = f } observe() {} disconnect() {} })
    const Foil = (await import('../../src/components/desk/FoilGlint.vue')).default
    const card = defineComponent({ render: () => h('section', { class: 'box' }, [h(Foil)]) })
    await mount(card)
    const box = $('.box')!, foil = $('.foil')!, at = (k: string) => foil.style.getPropertyValue(k)
    point('pointermove', 240, 30, box); await wait(50)
    expect(at('--foil-x')).toBe('')
    tell([{ isIntersecting: true }])
    point('pointermove', 240, 30, box); await wait(50)
    expect([at('--foil-x'), at('--foil-y'), box.style.transform.includes('rotateY(3.60deg)'), foil.classList.contains('lit')]).toEqual(['80.0%', '25.0%', true, true])
    box.dispatchEvent(new Event('pointerleave'))
    expect([box.style.transform, foil.classList.contains('lit')]).toEqual(['', false])
    point('pointermove', 100, 30, box)
    tell([{ isIntersecting: false }])
    expect([vi.getTimerCount(), box.style.transform]).toEqual([0, ''])
    point('pointermove', 10, 10, box)
    expect(vi.getTimerCount()).toBe(0)
    drop(); document.body.replaceChildren()
    m.calm = true
    await mount(card)
    point('pointermove', 240, 30, $('.box')!)
    expect([vi.getTimerCount(), $('.box')!.style.transform]).toEqual([0, ''])
  })
})

describe('箔光该停就停', () => {
  async function shine(inDialog: boolean) {
    vi.stubGlobal('IntersectionObserver', undefined)
    delete (window as { IntersectionObserver?: unknown }).IntersectionObserver
    const { useCover } = await import('../../src/design-system/rest'), { effectScope, ref } = await import('vue'), open = ref(false), scope = effectScope()
    scope.run(() => useCover(() => open.value))
    const Foil = (await import('../../src/components/desk/FoilGlint.vue')).default
    await mount(defineComponent({ render: () => h('div', inDialog ? { role: 'dialog' } : {}, [h('section', { class: 'outer' }, [h('div', { class: 'box' }, [h(Foil, { tilt: '.outer' })])])]) }))
    const lit = async () => { point('pointermove', 240, 30, $('.box')!); await wait(50); return $('.outer')!.style.transform !== '' }
    return { lit, cover: async (on: boolean) => { open.value = on; await flush() }, stop: () => scope.stop() }
  }
  it('倾的是点名的那一层；被弹窗盖住就归位不听，露出来接着来', async () => {
    const foil = await shine(false)
    expect([await foil.lit(), $('.box')!.style.transform]).toEqual([true, ''])
    await foil.cover(true)
    expect([$('.outer')!.style.transform, await foil.lit(), vi.getTimerCount()]).toEqual(['', false, 0])
    await foil.cover(false)
    expect(await foil.lit()).toBe(true)
    foil.stop()
  })
  it('自己就在弹窗、抽屉里的票根照样流转', async () => {
    const foil = await shine(true)
    await foil.cover(true)
    expect(await foil.lit()).toBe(true)
    foil.stop()
  })
})

describe('点了才下载的特效没下载成', () => {
  it('收回打开状态并说一声；再点一次会重新下载', async () => {
    const { ref } = await import('vue'), { lazyDesk } = await import('../../src/components/desk/lazy'), { toastState } = await import('../../src/composables/useToast')
    const open = ref(false), load = vi.fn(async () => { throw new Error('断网') }), warn = vi.spyOn(console, 'error').mockImplementation(() => {}), warn2 = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const Part = lazyDesk('剪报', load as never, () => { open.value = false })
    await mount(defineComponent({ render: () => (open.value ? h(Part) : null) }))
    for (let n = 1; n <= 2; n++) {
      open.value = true; await flush(); await flush()
      expect([open.value, load.mock.calls.length]).toEqual([false, n])
    }
    expect(toastState.list.at(-1)!.text).toContain('剪报没有加载出来')
    warn.mockRestore(); warn2.mockRestore()
  })
})

describe('样式不串门', () => {
  const FILES = [...['TeaRingLayer', 'NightMoth', 'TableOrnament', 'CinnabarStamp', 'SealMark', 'ScratchFoil', 'DogEar', 'FoilGlint', 'PaperClipper'].map((n) => `desk/${n}`), 'shell/WindowWeather', 'table/UnderDeskWall', 'table/BookplateShelf', 'table/OrnamentShelf']
  const read = (name: string) => readFileSync(`src/components/${name}.vue`, 'utf8')
  /** 弹窗、页面、对局外壳都在用的短名字：拿来当祖先就会命中外面那一层 */
  const COMMON = new Set(['body', 'stage', 'paper', 'foot', 'head', 'track', 'sheet', 'card', 'main', 'table', 'wrap', 'panel', 'menu', 'tools', 'grid', 'room', 'dialog', 'done', 'right', 'left', 'open', 'on', 'fill', 'page', 'back', 'end', 'side', 'bar', 'row', 'folded', 'paused', 'still', 'foil'])
  /** 编译后只有最后一段带作用域标记；前面那一串里至少要有一个别处不会用的名字，或者自己带着标记 */
  function strays(name: string) {
    const css = parse(read(name)).descriptor.styles.map((s) => compileStyle({ source: s.content, filename: name, id: 'data-v-x', scoped: s.scoped }).code).join('\n').replace(/\/\*[\s\S]*?\*\//g, '')
    const found: string[] = []
    for (const [, group] of css.matchAll(/([^{}]+)\{/g)) for (const one of group!.split(/,(?![^(]*\))/)) {
      const parts = one.trim().split(/\s*[\s>+~]\s*(?![^([]*[)\]])/)
      if (one.includes('@') || parts.length < 2) continue
      const outer = parts.slice(0, -1).join(' '), names = [...outer.matchAll(/\.([\w-]+)/g)].map(([, n]) => n!)
      if (names.length && !outer.includes('[data-v-x]') && names.every((n) => COMMON.has(n))) found.push(one.trim())
    }
    return found
  }
  it.each(FILES)('%s：没有用常见短名当祖先的选择器', (name) => { expect(strays(name)).toEqual([]) })
  it('这个检查抓得住：弹窗正文叫 .body，印章里的「.body canvas」会把外面的印画压扁', () => {
    const css = compileStyle({ source: '.body canvas { width: 60px; }', filename: 'x', id: 'data-v-x', scoped: true }).code
    expect(css).toContain('.body canvas[data-v-x]')
    expect(read('common/BaseDialog')).toContain('class="body"')
  })
  it('模板里的类名都不是 Tailwind 工具类，不会多出方框、隐藏或错位', async () => {
    const theme = readFileSync('node_modules/tailwindcss/index.css', 'utf8')
    const hits: string[] = []
    for (const name of FILES) {
      const source = read(name), template = source.slice(source.indexOf('<template>'), source.lastIndexOf('</template>'))
      const names = new Set([...template.matchAll(/class="([^"]*)"/g)].flatMap(([, v]) => v!.match(/[a-zA-Z][\w-]*/g) ?? []))
      const tailwind = await compile(theme), plain = tailwind.build([]).length
      if (tailwind.build([...names]).length === plain) continue
      for (const n of names) { const one = await compile(theme); if (one.build([n]).length !== plain) hits.push(`${name} ${n}`) }
    }
    expect(hits).toEqual([])
    expect((await compile(theme)).build(['ring'])).toContain('.ring')
  })
})
