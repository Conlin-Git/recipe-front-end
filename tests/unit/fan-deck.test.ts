// @vitest-environment jsdom
/** 开桌牌堆：首尾相接、绕圈、牌很少的时候、盲抽和换分类。 */
import { createApp, h, nextTick, ref, shallowRef, type App } from 'vue'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import FanDeckSelector from '../../src/components/games/FanDeckSelector.vue'
import { toastState } from '../../src/composables/useToast'
import { DECK, type DeckCard } from '../../src/games/deck'

let wide = false, calm = false
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: vi.fn(), vibrate: vi.fn() }))
vi.stubGlobal('matchMedia', (q: string) => ({ get matches() { return q.includes('min-width') ? wide : q.includes('reduced-motion') ? calm : false }, addEventListener: () => {}, removeEventListener: () => {} }))
Element.prototype.setPointerCapture = () => {}

let app: App | undefined
const cards = shallowRef<DeckCard[]>([]), at = ref(0), launched: string[] = []
const stage = () => document.querySelector<HTMLElement>('.stage')!
const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent!.includes(text))!
/** 台面上从左到右：离中间几格、是哪张牌（看得见的才算） */
function table() {
  const step = wide ? 156 : 124
  return [...document.querySelectorAll<HTMLElement>('.tcg')].map((el) => ({ d: Number(/translate3d\((-?[\d.]+)px/.exec(el.style.transform)![1]) / step, no: Number(el.querySelector('small')!.textContent!.slice(3)) - 1, seen: Number(el.style.opacity) > 0.03 }))
    .sort((a, b) => a.d - b.d)
}
const seen = () => Object.fromEntries(table().filter((t) => t.seen).map((t) => [Math.round(t.d), t.no]))
const middle = () => seen()[0]
async function mount(count: number, from = 0) {
  cards.value = DECK.slice(0, count); at.value = from; launched.length = 0
  app = createApp({ render: () => h(FanDeckSelector, { cards: cards.value, seals: { [DECK[0]!.id]: { icon: 'crown', text: '9 分 · 小麦' } }, modelValue: at.value, 'onUpdate:modelValue': (v: number) => { at.value = v }, onLaunch: (c: DeckCard) => launched.push(c.id) }) })
  app.use(createPinia()).mount(document.body.appendChild(document.createElement('div')))
  await nextTick()
}
const rest = async (ms = 400) => { await vi.advanceTimersByTimeAsync(ms); await nextTick() }
const press = (key: string) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
async function key(name: string, times = 1) { for (let i = 0; i < times; i++) { press(name); await rest() } }
let clock = 0
async function pointer(type: string, x: number, after = 300) {
  clock += after
  const e = new MouseEvent(type, { clientX: x, clientY: 0, bubbles: true })
  Object.defineProperties(e, { pointerId: { value: 1 }, pointerType: { value: 'touch' }, timeStamp: { value: clock } })
  stage().dispatchEvent(e)
  await nextTick()
}

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] }); wide = calm = false; toastState.list.length = 0; document.elementsFromPoint = () => [] })
afterEach(() => { app?.unmount(); app = undefined; document.body.innerHTML = ''; vi.useRealTimers(); vi.restoreAllMocks() })

describe('首尾相接', () => {
  it.each([[false, 7], [true, 7]])('停在第一张时左边接着最后几张（宽屏 %s），同时画的不超过 %i 张', async (big, most) => {
    wide = big
    await mount(20)
    expect(seen()).toMatchObject({ [-2]: 18, [-1]: 19, 0: 0, 1: 1, 2: 2 })
    expect(table().length).toBeLessThanOrEqual(most)
    await key('ArrowLeft')
    expect([at.value, seen()]).toEqual([19, expect.objectContaining({ [-1]: 18, 0: 19, 1: 0 })])
  })
  it('方向键一直按能绕圈，两个方向都行，每次只走一格', async () => {
    await mount(8)
    const path: number[] = []
    for (let i = 0; i < 10; i++) { await key('ArrowRight'); path.push(at.value) }
    expect(path).toEqual([1, 2, 3, 4, 5, 6, 7, 0, 1, 2])
    for (let i = 0; i < 4; i++) { await key('ArrowLeft'); path.push(at.value) }
    expect(path.slice(-4)).toEqual([1, 0, 7, 6])
    expect(middle()).toBe(6)
  })
  it('走过接口时没有卡片横穿台面：留在台上的每张都只挪一格', async () => {
    await mount(8, 7)
    const before = new Map([...document.querySelectorAll('.tcg')].map((el) => [el, Number((el as HTMLElement).dataset.v)]))
    const place = (el: Element) => Number(/translate3d\((-?[\d.]+)px/.exec((el as HTMLElement).style.transform)![1])
    const was = new Map([...before.keys()].map((el) => [el, place(el)]))
    await key('ArrowRight')
    const kept = [...document.querySelectorAll('.tcg')].filter((el) => was.has(el))
    expect(kept.length).toBeGreaterThan(4)
    for (const el of kept) expect(place(el) - was.get(el)!).toBeCloseTo(-124, 1)
  })
  it('从第一张往右拖能拖到最后几张，跟手，松手落到最近的一张', async () => {
    await mount(20)
    await pointer('pointerdown', 0); await pointer('pointermove', 132); await pointer('pointermove', 264)
    expect([middle(), at.value]).toEqual([18, 0])
    await pointer('pointerup', 264)
    expect([at.value, middle()]).toEqual([18, 18])
  })
  it('滚轮往上越过第一张；刻度尺标出当前格，首尾两格算邻居', async () => {
    await mount(20)
    stage().dispatchEvent(new WheelEvent('wheel', { deltaY: -60, cancelable: true }))
    await rest()
    const ticks = () => [...document.querySelectorAll('.ticks i')].flatMap((el, i) => (el.classList.contains('on') ? [`on${i}`] : el.classList.contains('near') ? [`near${i}`] : []))
    expect([at.value, ticks()]).toEqual([19, ['near0', 'near18', 'on19']])
  })
  it('按刻度尺从近的那边过去', async () => {
    await mount(20)
    const box = (left: number) => () => ({ left, right: left + 4 }) as DOMRect
    const marks = document.querySelectorAll<HTMLElement>('.ticks i')
    marks[0]!.getBoundingClientRect = box(0); marks[19]!.getBoundingClientRect = box(196)
    const tapRuler = (x: number) => { const e = new MouseEvent('pointerdown', { clientX: x, bubbles: true }); Object.defineProperty(e, 'pointerId', { value: 1 }); document.querySelector('.ruler')!.dispatchEvent(e) }
    tapRuler(190); await rest()
    expect([at.value, Number(document.querySelector<HTMLElement>('.tcg.center')!.dataset.v)]).toEqual([18, -2])
    tapRuler(500); await rest() // 划出尺子外面停在最后一格，不绕过去
    expect(at.value).toBe(19)
  })
})

describe('牌很少的时候', () => {
  it('一张：左右都不动，不会冒出第二张', async () => {
    await mount(1)
    await key('ArrowRight'); await key('ArrowLeft')
    expect([at.value, seen()]).toEqual([0, { 0: 0 }])
    expect(button('盲抽').disabled).toBe(true)
  })
  it('两张：不绕圈，到头就停，拉过头会弹回来', async () => {
    await mount(2)
    expect(seen()).toEqual({ 0: 0, 1: 1 })
    await key('ArrowRight', 3)
    expect([at.value, seen()]).toEqual([1, { [-1]: 0, 0: 1 }])
    await pointer('pointerdown', 400); await pointer('pointermove', 0)
    expect(table().at(-1)!.d).toBeGreaterThan(-1.2)
    await pointer('pointerup', 0)
    expect([at.value, middle()]).toEqual([1, 1])
  })
  it.each([3, 4, 5, 6, 7])('%i 张：能绕圈，停着和走动的每一帧里同一张牌都只有一份', async (count) => {
    wide = true
    await mount(count)
    const once = () => { const all = table().map((t) => t.no); expect(new Set(all).size).toBe(all.length); expect(all.length).toBeLessThanOrEqual(count) }
    for (let i = 0; i < count + 2; i++) {
      press(i % 5 === 4 ? 'ArrowLeft' : 'ArrowRight')
      for (let f = 0; f < 26; f++) { await rest(16); once() }
      expect(middle()).toBe(at.value)
      expect(seen()).toMatchObject({ [-1]: (at.value + count - 1) % count, 1: (at.value + 1) % count })
    }
  })
  it('三张：绕到对面的那张先淡掉再从另一边出来，不会突然跳过去', async () => {
    await mount(3)
    let last = new Map(table().map((t) => [t.no, t]))
    press('ArrowRight')
    for (let f = 0; f < 26; f++) {
      await rest(16)
      const now = new Map(table().map((t) => [t.no, t]))
      for (const [no, t] of now) { const was = last.get(no); if (was && Math.abs(t.d - was.d) > 1.5) expect([t, was].every((s) => { const el = Math.abs(s.d); return el > 1.2 })).toBe(true) }
      last = now
    }
    expect(seen()).toEqual({ [-1]: 0, 0: 1, 1: 2 })
  })
})

describe('盲抽', () => {
  it.each([[2, 0], [3, 2], [8, 7], [30, 28]])('%i 张、从第 %i 张起：停在另一张上，说的就是停下的那张', async (count, from) => {
    await mount(count, from)
    button('盲抽').click()
    await rest(2400)
    expect(at.value).not.toBe(from)
    expect(middle()).toBe(at.value)
    expect(toastState.list.map((t) => t.text)).toContainEqual(`抽中 ${DECK[at.value]!.rarity}：《${DECK[at.value]!.name}》！`)
    expect(button('盲抽').disabled).toBe(false)
  })
  it('一直往前转，过了接口也不倒回来', async () => {
    await mount(20, 19)
    button('盲抽').click()
    const steps: number[] = []
    for (let i = 0; i < 40; i++) { steps.push(Number(document.querySelector<HTMLElement>('.tcg.center')!.dataset.v)); await rest(100) }
    expect(steps.every((v, i) => !i || v >= steps[i - 1]!)).toBe(true)
    expect(steps.at(-1)).toBeGreaterThan(19)
  })
  it('减弱动效时一步到位', async () => {
    calm = true
    await mount(5, 4)
    button('盲抽').click()
    await rest(0)
    expect([at.value !== 4, middle() === at.value, toastState.list.length]).toEqual([true, true, 1])
  })
})

it('绕了几圈再换分类：从新分类的第一张开始，转到一半的盲抽也停下', async () => {
  await mount(8)
  await key('ArrowRight', 11)
  expect(at.value).toBe(3)
  button('盲抽').click()
  await rest(120)
  cards.value = DECK.slice(5, 25); at.value = 0
  await rest(3000)
  expect([at.value, middle(), document.querySelector('.tcg.center h3 span')!.textContent, button('盲抽').disabled]).toEqual([0, 0, DECK[5]!.name, false])
})
it('外面直接指定停在哪张也跟着走', async () => {
  await mount(20)
  await key('ArrowLeft')
  at.value = 5
  await rest()
  expect(middle()).toBe(5)
})
it('点中间那张开局，点旁边那张换过去；绕过接口以后也一样', async () => {
  await mount(20)
  const tap = async (v: string) => { document.elementsFromPoint = () => [document.querySelector(`.tcg[data-v="${v}"]`)!]; await pointer('pointerdown', 50); await pointer('pointerup', 50); await rest() }
  await tap('-1')
  expect([at.value, launched]).toEqual([19, []])
  await tap('-1')
  expect(launched).toEqual([DECK[19]!.id])
  await tap('0')
  expect(document.querySelector('.tcg.center .seal')!.textContent!.trim()).toBe('9 分 · 小麦')
  expect(document.querySelector('.tcg.center .seal svg')!.getAttribute('data-icon')).toBe('crown')
})
