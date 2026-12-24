// @vitest-environment jsdom
/** 客厅与厨房的小动作：方糖偷玩（不和推杯子撞上、被撞见就收）、嘴角的碎屑、撕胶带重贴、落笔的铅笔声与吸墨、打卡后盖章。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref, type App, type Component } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Checkin } from '../../src/api/life'

const m = vi.hoisted(() => ({ calm: false, play: vi.fn(), notes: vi.fn(), checkin: vi.fn(), animate: vi.fn() }))
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: m.play, vibrate: () => {} }))
vi.mock('../../src/api/life', async (load) => ({ ...(await load<object>()), getMascot: vi.fn(async () => { throw new Error('没有') }), listZines: vi.fn(async () => []), getFeaturedNotes: m.notes, createCheckin: m.checkin }))
vi.stubGlobal('matchMedia', (q: string) => ({ matches: m.calm && q.includes('reduced-motion'), addEventListener: () => {}, removeEventListener: () => {} }))

let app: App | null = null
const flush = async () => { for (let i = 0; i < 12; i++) { await Promise.resolve(); await nextTick() } }
const go = async (ms: number) => { await vi.advanceTimersByTimeAsync(ms); await flush() }
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)
async function mount(component: Component, props: Record<string, unknown> = {}, login = false) {
  const page = { render: () => null }, router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)', component: page }] }), pinia = createPinia()
  setActivePinia(pinia)
  await router.push('/')
  if (login) (await import('../../src/stores/auth')).useAuthStore().token = 't'
  app = createApp({ render: () => h(component, props) })
  app.use(pinia).use(router).mount(document.body.appendChild(document.createElement('div')))
  await flush()
}
const played = (name: string) => m.play.mock.calls.filter(([n]) => n === name).length
/** jsdom 没有指针事件的编号和坐标 */
const point = (type: string, x: number, at = 0) => Object.defineProperty(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { pointerId: 1, button: 0, clientX: x, clientY: 0, pointerType: 'touch' }), 'timeStamp', { value: at })

beforeEach(() => {
  vi.resetModules()
  localStorage.clear()
  sessionStorage.clear()
  m.calm = false
  for (const f of [m.play, m.notes, m.checkin, m.animate]) f.mockReset()
  Object.defineProperty(document, 'hidden', { value: false, configurable: true })
  // 动画记下来，不真的放
  Element.prototype.animate = function (this: Element, ...a: unknown[]) { m.animate(this, ...a); return { finished: new Promise(() => {}), cancel() {} } } as never
  Element.prototype.setPointerCapture = () => {}
  HTMLCanvasElement.prototype.getContext = (() => null) as never
})
afterEach(() => { app?.unmount(); app = null; vi.useRealTimers(); document.body.replaceChildren() })

describe('方糖偷玩', () => {
  async function open() {
    // 先下载好，计时才准
    await Promise.all([import('../../src/components/home/CupPush.vue'), import('../../src/components/home/SneakToy.vue')])
    const Desk = (await import('../../src/components/home/DeskMascot.vue')).default
    vi.useFakeTimers()
    await mount(Desk, { rooms: 0, name: '' })
  }
  const toy = () => !!$('.sneak-toy'), cup = () => !!$('.cup-push'), line = () => $('.line')!.textContent!
  const poke = async (type = 'pointermove') => { document.body.dispatchEvent(new Event(type, { bubbles: true })); await flush() }

  it('20 秒没动静才出来，全程不出声，赶在 40 秒推杯子之前自己收好，两段从不同时出现', async () => {
    await open()
    await go(19_000)
    expect(toy()).toBe(false)
    await go(1100)
    expect(toy()).toBe(true)
    let last = 20
    for (let t = 21; t <= 46; t++) { await go(1000); if (toy()) last = t; expect(toy() && cup(), `第 ${t} 秒`).toBe(false) }
    expect(last).toBeLessThan(34)
    expect(m.play).not.toHaveBeenCalled()
    expect(cup()).toBe(true)
  })
  it('正说着能点的话（出刊了）时被撞见：只惊一下，不把那条链接换掉', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 3, 10) })
    vi.mocked((await import('../../src/api/life')).listZines).mockResolvedValueOnce(['2026-11'])
    await import('../../src/components/home/SneakToy.vue')
    await mount((await import('../../src/components/home/DeskMascot.vue')).default, { rooms: 0, name: '' }, true)
    expect(line()).toContain('手账刊出炉')
    await go(22_000)
    expect(toy()).toBe(true)
    await poke()
    expect($('.comic-pop')!.textContent).toBe('！')
    expect([line().includes('手账刊出炉'), $('.line')!.tagName]).toEqual([true, 'BUTTON'])
  })
  it('自己收好以后没人来就不再玩；来过人了，下一个 20 秒又会玩', async () => {
    await open()
    await go(20_100); expect(toy()).toBe(true)
    await go(15_000); expect(toy()).toBe(false)
    for (let t = 36; t < 78; t++) { await go(1000); expect(toy(), `第 ${t} 秒`).toBe(false) }
    await poke()
    await go(20_100)
    expect(toy()).toBe(true)
  })
  it.each(['pointermove', 'pointerdown', 'keydown'])('%s 撞见它：冒「！」、改口装没事、东西收走，监听一个不剩', async (type) => {
    await open()
    const before = line()
    await go(23_000)
    expect(toy()).toBe(true)
    expect(document.querySelector('.mascot-bar')!.classList).toContain('pushing')
    const off = vi.spyOn(window, 'removeEventListener')
    await poke(type)
    expect($('.comic-pop')!.textContent).toBe('！')
    expect(played('pop')).toBe(1)
    expect(line()).not.toBe(before)
    // 连着动不会惊第二次
    await poke(type)
    expect(document.querySelectorAll('.comic-pop')).toHaveLength(1)
    await go(500)
    expect(toy()).toBe(false)
    expect(document.querySelector('.mascot-bar')!.classList).not.toContain('pushing')
    expect(new Set(off.mock.calls.map(([t]) => t))).toEqual(new Set(['pointermove', 'pointerdown', 'keydown']))
  })
  it('每次打开页面最多玩三回', async () => {
    await open()
    let times = 0
    for (let i = 0; i < 6; i++) { await go(20_100); if (toy()) times++; await poke(); await go(500) }
    expect(times).toBe(3)
  })
  it('正在输入、有弹窗、减弱动效、在后台时都不演；演到一半切走就收掉，不留定时器以外的动静', async () => {
    await open()
    const input = document.body.appendChild(document.createElement('input'))
    input.focus()
    await go(21_000); expect(toy()).toBe(false)
    input.remove()
    m.calm = true
    await go(20_000); expect(toy()).toBe(false)
    m.calm = false
    await poke()
    await go(20_100); expect(toy()).toBe(true)
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    await flush()
    expect(toy()).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('嘴角的碎屑', () => {
  const desk = async () => mount((await import('../../src/components/home/DeskMascot.vue')).default, { rooms: 0, name: '' })
  it('刚做完菜回来：说出那道菜、沾着碎屑，摸一下头就擦掉；离开再回来不会又沾上', async () => {
    const { leaveCooked } = await import('../../src/components/mascot/crumb')
    leaveCooked('番茄牛腩')
    await desk()
    expect($('.line')!.textContent).toContain('番茄牛腩')
    expect($('.crumb')).not.toBeNull()
    expect(sessionStorage.getItem('fz_cooked')).toBeNull()
    $('.figure')!.click()
    await nextTick()
    expect($('.crumb')).toBeNull()
    app!.unmount()
    document.body.replaceChildren()
    await desk()
    expect([$('.crumb'), $('.line')!.textContent!.includes('番茄牛腩')]).toEqual([null, false])
  })
  it.each(['{坏的', '5', 'null', '""'])('存的东西不对（%s）就当没做过菜', async (saved) => {
    sessionStorage.setItem('fz_cooked', saved)
    await desk()
    expect($('.crumb')).toBeNull()
  })
  it('按菜名猜颜色，先看主料；猜不出来是酱汁色', async () => {
    const { crumbOf } = await import('../../src/components/mascot/crumb')
    expect(['番茄炒蛋', '麻婆豆腐', '清炒菠菜', '南瓜粥', '皮蛋瘦肉粥', '白米饭', '红烧肉'].map(crumbOf)).toEqual(['var(--paint-red)', 'var(--paint-red)', 'var(--felt)', 'var(--gold)', 'var(--gold)', 'var(--ivory)', 'var(--paint-brown)'])
  })
})

describe('撕胶带', () => {
  const note = (id: number) => ({ id, text: `便条${id}`, color: 'pink', emoji: '', rotate: 0, likes: 0, liked: false, author: '阿福', created_at: '2026-12-24T10:00:00' })
  async function strip(count = 6) {
    await import('../../src/components/life/peelTape')
    m.notes.mockResolvedValue({ total: count, notes: Array.from({ length: count }, (_, i) => note(i + 1)) })
    vi.useFakeTimers()
    await mount((await import('../../src/components/home/FridgeStrip.vue')).default, {}, true)
  }
  const tapes = (id: number) => [...document.querySelectorAll<HTMLElement>('.note')].filter((n) => n.querySelector('p')!.textContent === `便条${id}`).map((n) => n.querySelector<HTMLElement>('.washi')!)
  const tilt = (el: HTMLElement) => parseFloat(el.style.getPropertyValue('--tape'))
  const paused = () => $('.track')!.classList.contains('paused')
  const send = async (el: Element, type: string, x: number, at = 0) => { el.dispatchEvent(point(type, x, at)); await flush() }
  const found = () => JSON.parse(localStorage.getItem('fz_found') ?? '[]')

  it('按住就停住滚动，往右撕右边翘、往左撕左边翘；松手贴歪、重复的那几份一起歪，1.5 秒后接着滚', async () => {
    await strip()
    const [tape, twin] = tapes(2)
    await send(tape!, 'pointerdown', 100)
    expect(paused()).toBe(true)
    await send(tape!, 'pointermove', 142, 100)
    expect([tape!.classList.contains('peeling'), tape!.dataset.side, tape!.style.getPropertyValue('--peel')]).toEqual([true, 'right', '0.500'])
    expect(played('tapeRip')).toBe(1)
    await send(tape!, 'pointermove', 58, 220)
    expect(tape!.dataset.side).toBe('left')
    await send(tape!, 'pointerup', 58, 260)
    expect([tape!.classList.contains('peeling'), tape!.style.getPropertyValue('--peel')]).toEqual([false, ''])
    expect(Math.abs(tilt(tape!))).toBeGreaterThanOrEqual(2.5)
    expect(tilt(tape!)).not.toBe(-2)
    expect(tilt(twin!)).toBe(tilt(tape!))
    expect(tilt(tapes(3)[0]!)).toBe(-2)
    expect(found()).toContain('tape')
    await go(1400); expect(paused()).toBe(true)
    await go(200); expect(paused()).toBe(false)
  })
  it('只是碰了一下、没撕起来：角度不变、不出声、不算玩过；撕得不够远也不算', async () => {
    await strip()
    const tape = tapes(1)[0]!
    await send(tape, 'pointerdown', 100); await send(tape, 'pointermove', 102, 50); await send(tape, 'pointerup', 102, 80)
    expect([tilt(tape), m.play.mock.calls.length]).toEqual([-2, 0])
    await send(tape, 'pointerdown', 100, 200); await send(tape, 'pointermove', 125, 300); await send(tape, 'pointerup', 125, 340)
    expect(tilt(tape)).not.toBe(-2)
    expect(found()).not.toContain('tape')
  })
  it('还没下载好就松手：胶带没动过，滚动照样恢复', async () => {
    await strip()
    const tape = tapes(1)[0]!
    tape.dispatchEvent(point('pointerdown', 100))
    tape.dispatchEvent(point('pointerup', 100))
    await flush()
    await send(tape, 'pointermove', 170, 90)
    expect([tilt(tape), tape.classList.contains('peeling')]).toEqual([-2, false])
    await go(1600)
    expect(paused()).toBe(false)
  })
  it('撕到一半离开首页：便条不再晃，不留帧和定时器', async () => {
    await strip()
    const tape = tapes(1)[0]!
    await send(tape, 'pointerdown', 100); await send(tape, 'pointermove', 160, 40)
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    app!.unmount(); app = null
    expect(vi.getTimerCount()).toBe(0)
  })
  it('镇纸按着时整排停住，松开接着滚', async () => {
    await strip()
    const { weighted } = await import('../../src/components/desk/deskLife')
    weighted.value = true; await nextTick(); expect(paused()).toBe(true)
    weighted.value = false; await nextTick(); expect(paused()).toBe(false)
  })
})

describe('铅笔和墨水', () => {
  it('选字过程中不响，选定响一声；删字不响；清空后重新写第一个字就响', async () => {
    const { useInkTyping } = await import('../../src/composables/useInkTyping'), ink = useInkTyping()
    let now = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    const field = { value: '' }, count = () => played('pencil')
    const input = (value: string, inputType = 'insertText', isComposing = false) => { now += 200; field.value = value; ink.input({ target: field, inputType, isComposing } as unknown as Event) }
    ink.compositionstart()
    input('n', 'insertCompositionText', true); input('ni', 'insertCompositionText', true)
    expect(count()).toBe(0)
    field.value = '你'
    ink.compositionend({ target: field, data: '你' } as unknown as Event)
    ink.input({ target: field, inputType: 'insertText', isComposing: false } as unknown as Event) // 有的浏览器会补一次
    expect(count()).toBe(1)
    input('', 'deleteContentBackward')
    expect(count()).toBe(1)
    input('今天吃什么')
    field.value = '' // 发出去以后由页面清空，没有事件
    input('好')
    expect(count()).toBe(3)
    // 选到一半按 Esc
    ink.compositionstart(); now += 500; ink.compositionend({ target: field, data: '' } as unknown as Event)
    expect(count()).toBe(3)
    vi.mocked(performance.now).mockRestore()
  })
  it('刚发出的提问吸墨一次；载入历史、接着看没写完的回答都不触发', async () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
    Element.prototype.scrollTo = () => {}
    await mount((await import('../../src/components/chat/MessageList.vue')).default)
    const chat = (await import('../../src/stores/chat')).useChatStore()
    const inked = () => m.animate.mock.calls.filter(([, frames]) => JSON.stringify(frames).includes('textShadow')).map(([el]) => (el as Element).textContent)
    chat.setMessages([{ id: 1, role: 'user', content: '旧问题' }, { id: 2, role: 'assistant', content: '旧回答' }])
    await flush()
    chat.addMessage({ role: 'assistant', content: '' }); chat.setStreaming(true)
    await flush()
    expect(inked()).toEqual([])
    chat.setStreaming(false)
    chat.addMessage({ role: 'user', content: '新问题' }); chat.addMessage({ role: 'assistant', content: '' }); chat.setPending(true)
    await flush()
    expect(inked()).toHaveLength(1)
    expect(inked()[0]).toContain('新问题')
    chat.setPending(false)
    chat.setMessages([{ id: 1, role: 'user', content: '旧问题' }, { id: 3, role: 'user', content: '新问题' }, { id: 4, role: 'assistant', content: '答' }])
    await flush()
    expect(inked()).toHaveLength(1)
    vi.unstubAllGlobals()
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: m.calm && q.includes('reduced-motion'), addEventListener: () => {}, removeEventListener: () => {} }))
  })
})

describe('打卡后盖章', () => {
  const item = { id: 77, recipe_id: null, recipe_name: '葱油拌面', photo: '', photo_w: 0, photo_h: 0, rating: 5, note: '少放糖', likes: 0, liked: false, mine: true, author: '阿福', avatar: null, created_at: '2026-12-24T18:00:00' } as Checkin
  const open = ref(true), done = vi.fn(), closed = vi.fn()
  async function form() {
    await import('../../src/components/desk/CinnabarStamp.vue')
    const Form = (await import('../../src/components/life/CheckinForm.vue')).default
    open.value = true
    done.mockReset(); closed.mockReset()
    await mount({ render: () => h(Form, { open: open.value, recipe: { id: 3, title: '葱油拌面' }, onDone: done, onClose: () => { closed(); open.value = false } }) })
  }
  async function submit() {
    document.querySelectorAll<HTMLElement>('.form [role="radio"]')[4]!.click()
    await flush()
    document.querySelector('.form')!.dispatchEvent(new Event('submit', { cancelable: true }))
    await vi.waitFor(async () => { await flush(); if (!m.checkin.mock.calls.length) throw new Error('还没提交') })
    await flush()
  }
  const press = async () => {
    await vi.waitFor(() => { if (!$('.pad')) throw new Error('还没下载好') })
    vi.useFakeTimers()
    for (const type of ['keydown', 'keyup']) $('.pad')!.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', bubbles: true }))
    await go(300)
  }
  const collect = async () => { [...document.querySelectorAll('button')].find((b) => b.textContent!.includes('收好'))!.click(); await flush() }
  it('成功后马上告诉外面，弹窗留着换成盖章；焦点还在弹窗里；盖好自己收，印记在这条打卡上', async () => {
    m.checkin.mockResolvedValue(item)
    await form()
    await submit()
    expect(done).toHaveBeenCalledWith(item)
    expect(closed).not.toHaveBeenCalled()
    expect(JSON.parse(sessionStorage.getItem('fz_cooked')!)).toBe('葱油拌面')
    expect($('.dialog')!.contains(document.activeElement)).toBe(true)
    await press()
    expect(JSON.parse(localStorage.getItem('fz_stamp_history')!)[0]).toMatchObject({ text: '光盘', scene: 'checkin', ref: '77', on: '葱油拌面' })
    expect(closed).not.toHaveBeenCalled()
    await go(1700)
    expect(closed).toHaveBeenCalledTimes(1)
  })
  it('不盖直接关：打卡照算；再打开是空表单', async () => {
    m.checkin.mockResolvedValue(item)
    await form()
    await submit()
    await collect()
    expect([done.mock.calls.length, closed.mock.calls.length, localStorage.getItem('fz_stamp_history')]).toEqual([1, 1, null])
    open.value = true
    await flush()
    expect([$('.thanks'), $('.form [aria-checked="true"]')]).toEqual([null, null])
    expect($('.form')).not.toBeNull()
  })
  it('盖完自己先关了、马上又打开写下一条：迟到的自动收起不会把新表单关掉', async () => {
    m.checkin.mockResolvedValue(item)
    await form()
    await submit()
    await press()
    await collect()
    open.value = true
    await flush()
    await go(3000)
    expect(closed).toHaveBeenCalledTimes(1)
    expect($('.form')).not.toBeNull()
  })
  it('没打上：留在表单里，不盖章，方糖也闻不到', async () => {
    m.checkin.mockRejectedValue(new Error('断网'))
    await form()
    await submit()
    expect([$('.thanks'), done.mock.calls.length, sessionStorage.getItem('fz_cooked')]).toEqual([null, 0, null])
  })
})
