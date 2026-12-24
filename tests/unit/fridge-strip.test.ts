// @vitest-environment jsdom
/** 首页手账条：几张才滚、排几遍、未登录看示例、盖小红花的乐观更新与回滚、手指拨动和松手续播。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive } from 'vue'

const m = vi.hoisted(() => ({ get: vi.fn(), like: vi.fn(), push: vi.fn(), login: vi.fn(), error: vi.fn(), create: vi.fn(), pages: vi.fn(), success: vi.fn(), calm: false, auth: { token: 't', isLoggedIn: true } }))
vi.mock('../../src/api/life', () => ({ getFeaturedNotes: m.get, likeNote: m.like, createNote: m.create, getNotePages: m.pages, createVoiceNote: vi.fn() }))
vi.mock('../../src/design-system/sound', () => ({ play: () => {}, vibrate: () => {}, audioContext: () => ({}), duck: () => {} }))
vi.mock('../../src/composables/useToast', () => ({ toast: { error: m.error, success: m.success } }))
vi.mock('../../src/composables/useAchievements', () => ({ announceUnlocked: () => {}, trackAct: () => {} }))
vi.mock('../../src/stores/ui', () => ({ useUiStore: () => ({ requireLogin: m.login }) }))
vi.mock('../../src/stores/auth', () => ({ useAuthStore: () => m.auth }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: m.push }) }))
vi.stubGlobal('matchMedia', () => ({ matches: m.calm, addEventListener: () => {}, removeEventListener: () => {} }))
const { default: FridgeStrip } = await import('../../src/components/home/FridgeStrip.vue')

const note = (id: number, over = {}) => ({ id, text: `便条${id}`, color: 'pink', emoji: '', rotate: 9, likes: 0, liked: false, author: '阿福', created_at: '2026-12-24T10:00:00', ...over })
const settle = async () => { for (let i = 0; i < 5; i++) { await Promise.resolve(); await nextTick() } }
let app: ReturnType<typeof createApp> | null = null
async function mount(count: number, over = {}) {
  m.get.mockResolvedValue({ total: count + 20, notes: Array.from({ length: count }, (_, i) => note(i + 1, over)) })
  app = createApp({ render: () => h(FridgeStrip) })
  app.mount(document.body.appendChild(document.createElement('div')))
  await settle()
}
const lanes = () => [...document.querySelectorAll('.track ul')].map((ul) => ul.querySelectorAll('.note').length)
const find = (label: string) => [...document.querySelectorAll('button')].find((b) => (b.textContent + (b.ariaLabel ?? b.getAttribute('aria-label') ?? '')).includes(label))
beforeEach(() => { m.auth = reactive({ token: 't', isLoggedIn: true }); m.calm = false; for (const f of [m.get, m.like, m.push, m.login, m.error, m.create, m.pages, m.success]) f.mockReset(); m.pages.mockResolvedValue({ total_pages: 100, latest: 42, counts: { 1: 9, 42: 3 } }) })
afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren(); vi.useRealTimers() })

describe('排布', () => {
  it.each([[3, [3], false], [4, [8, 8], true], [6, [6, 6], true], [16, [16, 16], true]])('%i 张', async (count, expected, rolling) => {
    await mount(count, { likes: 1 })
    expect(lanes()).toEqual(expected)
    expect(!!document.querySelector('.rolling')).toBe(rolling)
    expect(!!document.querySelector('.add')).toBe(!rolling) // 不滚动时末尾有「来贴一张」
    if (rolling) expect(document.querySelector<HTMLElement>('.track')!.style.getPropertyValue('--time')).toBe(`${(expected as number[])[0]! * 4.5}s`)
    // 重复的不再让键盘走第二遍
    expect([...document.querySelectorAll('.like-seal')].filter((b) => b.getAttribute('tabindex') !== '-1')).toHaveLength(count)
  })
  it('系统减弱动态效果时不滚动；倾角限制在 3 度内', async () => {
    m.calm = true
    await mount(8)
    expect(lanes()).toEqual([8])
    expect(document.querySelector<HTMLElement>('.note')!.style.getPropertyValue('--r')).toBe('3deg')
  })
  it('没登录看示例，不能点赞，不请求接口；入口引导登录', async () => {
    m.auth.token = ''; m.auth.isLoggedIn = false
    await mount(0)
    expect(m.get).not.toHaveBeenCalled()
    expect(lanes()).toEqual([3])
    expect(document.querySelector('.like-seal')).toBeNull()
    const sample = document.querySelector<HTMLElement>('.note')!
    sample.click(); sample.click(); await settle()
    expect(m.like).not.toHaveBeenCalled()
    find('登录后翻看手账本')!.click()
    expect(m.login).toHaveBeenCalledWith('/life/wall?compose=1')
    // 就地登录后换成真的
    m.get.mockResolvedValue({ total: 5, notes: [1, 2, 3, 4, 5].map((i) => note(i)) })
    m.auth.token = 'x'; m.auth.isLoggedIn = true
    await settle()
    expect(document.body.textContent).toContain('便条5')
    expect(document.body.textContent).not.toContain('西瓜')
  })
  it('只有滚动时才在失去焦点后归位；自己滑着看的不能被弹回开头', async () => {
    const blur = () => { const door = document.querySelector('.door')!; door.scrollLeft = 300; door.dispatchEvent(new Event('focusout', { bubbles: true })); return door.scrollLeft }
    m.calm = true
    await mount(8)
    expect(blur()).toBe(300)
    app!.unmount(); m.calm = false
    await mount(8)
    expect(blur()).toBe(0)
  })
  it('取不到时只留「来贴一张」', async () => {
    m.get.mockRejectedValue(new Error('断网'))
    app = createApp({ render: () => h(FridgeStrip) }); app.mount(document.body.appendChild(document.createElement('div')))
    await settle()
    expect(lanes()).toEqual([0])
    expect(find('来贴一张')).toBeDefined()
  })
})

describe('现场贴便条', () => {
  it('登录后点「贴一张」就地打开编辑器，不离开首页；贴完排到最前面', async () => {
    await mount(6)
    find('+ 贴一张')!.click()
    await vi.waitFor(() => expect(document.querySelector('.compose')).not.toBeNull())
    expect(m.push).not.toHaveBeenCalled()
    expect(document.querySelectorAll('.swatches button')).toHaveLength(4)
    const area = document.querySelector('textarea')!
    area.value = '晚上带杯奶茶'; area.dispatchEvent(new Event('input')); await nextTick()
    m.create.mockResolvedValue({ id: 5, unlocked: [] })
    document.querySelector('.compose')!.dispatchEvent(new Event('submit', { cancelable: true }))
    await settle()
    expect(m.create).toHaveBeenCalledWith(expect.objectContaining({ text: '晚上带杯奶茶', color: 'yellow' }))
    expect(document.querySelector('.note p')!.textContent).toBe('便条5')
  })

  const row = () => document.querySelector('.pager')!.parentElement!, no = () => document.querySelector<HTMLInputElement>('.pager input')!
  const go = async (label: string) => { document.querySelector<HTMLButtonElement>(`.pager [aria-label="${label}"]`)!.click(); await nextTick() }
  const type = async (value: string) => { no().value = value; no().dispatchEvent(new Event('change')); await nextTick() }
  const write = async () => { const area = document.querySelector('textarea')!; area.value = '晚上带杯奶茶'; area.dispatchEvent(new Event('input')); await nextTick() }
  const post = async () => { document.querySelector('.compose')!.dispatchEvent(new Event('submit', { cancelable: true })); await settle() }
  const start = async () => { await mount(6); find('+ 贴一张')!.click(); await vi.waitFor(() => expect(document.querySelector('.pager')).not.toBeNull()); await settle(); m.create.mockResolvedValue({ id: 5, unlocked: [] }) }
  it('默认贴到最近有新留言的那页，写明第几页、已有几张；贴完说贴在哪了，点一下就过去看', async () => {
    await start()
    expect([no().value, row().textContent, find('啪！')!.textContent!.trim()]).toEqual(['42', expect.stringContaining('已有 3 张'), '啪！贴到第 42 页'])
    await write(); await post()
    expect(m.create).toHaveBeenCalledWith(expect.objectContaining({ page: 42 }))
    const [text, options] = m.success.mock.calls.at(-1)!
    expect([text, options.action.label]).toEqual(['贴在手账本第 42 页了', '去看看'])
    options.action.run()
    expect(m.push).toHaveBeenCalledWith('/life/wall?page=42')
  })
  it('能前后调、能直接输页码；到头停住，输错了说清楚并还原', async () => {
    await start()
    await go('往后一页')
    expect([no().value, row().textContent]).toEqual(['43', expect.stringContaining('还空着')])
    await go('往前一页'); await go('往前一页')
    expect(no().value).toBe('41')
    for (const bad of ['0', '101', '3.5', '']) { m.error.mockClear(); await type(bad); expect([bad, no().value, m.error.mock.calls]).toEqual([bad, '41', [['请输入 1 到 100 之间的页码']]]) }
    await type('100')
    expect(document.querySelector<HTMLButtonElement>('[aria-label="往后一页"]')!.disabled).toBe(true)
    await type('1')
    expect([document.querySelector<HTMLButtonElement>('[aria-label="往前一页"]')!.disabled, row().textContent]).toEqual([true, expect.stringContaining('已有 9 张')])
    await write(); await post()
    expect(m.create).toHaveBeenCalledWith(expect.objectContaining({ page: 1 }))
  })
  it('页码还没挑好：先点了提交就等它挑好再贴；已经自己改过的，挑好了也不覆盖', async () => {
    let ready = (_: object) => {}
    m.pages.mockImplementation(() => new Promise((ok) => { ready = ok }))
    await start()
    expect(row().textContent).toContain('正在看哪页有新留言')
    await write(); await post()
    expect(m.create).not.toHaveBeenCalled()
    ready({ latest: 42, counts: { 42: 3 } }); await settle()
    expect(m.create).toHaveBeenCalledWith(expect.objectContaining({ page: 42 }))
    app!.unmount(); document.body.replaceChildren()
    await start()
    await type('7')
    ready({ latest: 42, counts: { 42: 3 } }); await settle()
    expect(no().value).toBe('7')
  })
  it('目录取不到、或者整本还空着：从第 1 页开始，照样能贴', async () => {
    m.pages.mockRejectedValueOnce(new Error('断网'))
    await start()
    expect([no().value, m.error.mock.calls]).toEqual(['1', []])
    app!.unmount(); document.body.replaceChildren()
    m.pages.mockResolvedValue({ latest: null, counts: {} })
    await start()
    expect([no().value, row().textContent]).toEqual(['1', expect.stringContaining('还空着')])
  })
})

describe('互动', () => {
  /** 滚动时同一张有两份 */
  const copies = (id: number) => [...document.querySelectorAll<HTMLElement>('.note')].filter((el) => el.querySelector('p')!.textContent === `便条${id}`)
  const seals = (id: number) => copies(id).map((el) => el.querySelector<HTMLButtonElement>('.like-seal'))
  const twice = async (id: number, copy = 0) => { const el = copies(id)[copy]!; el.click(); vi.advanceTimersByTime(120); el.click(); await nextTick() }
  it('盖小红花立即生效，两份一起变；失败退回并提示', async () => {
    vi.useFakeTimers()
    vi.advanceTimersByTime(1000)
    await mount(6, { likes: 2 })
    m.like.mockResolvedValue({ liked: true, likes: 5 })
    seals(2)[1]!.click(); await nextTick()
    expect(seals(2).map((b) => [b!.getAttribute('aria-pressed'), b!.textContent])).toEqual([['true', '赞3'], ['true', '赞3']])
    await settle()
    expect(seals(2)[0]!.textContent).toBe('赞5') // 以服务端回的为准
    m.like.mockRejectedValue(new Error('便条不在了'))
    seals(4)[0]!.click(); await nextTick()
    expect(seals(4)[0]!.getAttribute('aria-pressed')).toBe('true')
    await settle()
    expect(seals(4).map((b) => [b!.getAttribute('aria-pressed'), b!.textContent])).toEqual([['false', '✿2'], ['false', '✿2']])
    expect(m.error).toHaveBeenCalledWith('便条不在了')
  })
  it('没有赞时不露出圆印，双击便条盖上第一朵；点一下、慢慢点两下都不算；没盖成就收回去', async () => {
    vi.useFakeTimers()
    vi.advanceTimersByTime(1000)
    await mount(6)
    expect(document.querySelector('.like-seal')).toBeNull()
    copies(1)[0]!.click(); vi.advanceTimersByTime(400); copies(1)[0]!.click(); await settle()
    vi.advanceTimersByTime(400)
    copies(1)[0]!.click(); copies(2)[0]!.click(); await settle() // 一张点一下也不算
    expect(m.like).not.toHaveBeenCalled()
    m.like.mockResolvedValue({ liked: true, likes: 1 })
    await twice(3, 1); await settle()
    expect(m.like).toHaveBeenCalledExactlyOnceWith(3)
    expect(seals(3).map((b) => b?.textContent)).toEqual(['✿1', '✿1'])
    m.like.mockRejectedValue(new Error('断网'))
    await twice(5); await settle()
    expect([seals(5), m.error.mock.calls]).toEqual([[null, null], [['断网']]])
  })
  it('自己的便条不能盖，不发请求；同一条半秒之内只发一次', async () => {
    vi.useFakeTimers()
    vi.advanceTimersByTime(1000)
    m.get.mockResolvedValue({ total: 2, notes: [note(1, { mine: true, likes: 3 }), note(2, { likes: 1 })] })
    app = createApp({ render: () => h(FridgeStrip) }); app.mount(document.body.appendChild(document.createElement('div')))
    await settle()
    await twice(1); seals(1)[0]!.click(); await settle()
    expect([m.like.mock.calls.length, seals(1)[0]!.textContent, m.error.mock.calls[0]![0]]).toEqual([0, '赞3', '不能给自己盖小红花，留给朋友来贴吧'])
    m.like.mockResolvedValue({ liked: true, likes: 2 })
    seals(2)[0]!.click(); await settle()
    vi.advanceTimersByTime(400)
    seals(2)[0]!.click(); await settle()
    expect(m.like).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(200)
    seals(2)[0]!.click(); await settle()
    expect(m.like).toHaveBeenCalledTimes(2)
  })
  it('手指按住就停、左右拨动进度、松手 1.5 秒后续播；鼠标不参与拨动；暂停按钮优先', async () => {
    vi.useFakeTimers()
    await mount(6)
    const door = document.querySelector('.door')!, track = document.querySelector<HTMLElement>('.track')!
    const roll = { currentTime: 1000 }
    track.getAnimations = () => [roll] as never
    Object.defineProperty(track, 'scrollWidth', { value: 2700 }) // 半程 1350px 走 27 秒，1px 等于 20ms
    const send = (type: string, x: number, pointerType = 'touch') => { door.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { pointerId: 1, clientX: x, pointerType })); return nextTick() }
    const paused = () => track.classList.contains('paused')
    await send('pointerdown', 100, 'mouse'); expect(paused()).toBe(false)
    await send('pointerdown', 100); expect(paused()).toBe(true)
    await send('pointermove', 80); expect(roll.currentTime).toBe(1400)
    await send('pointermove', 180); expect(roll.currentTime).toBe(26_400) // 往回拨过开头，接到末尾
    await send('pointerup', 180)
    vi.advanceTimersByTime(1400); await nextTick(); expect(paused()).toBe(true)
    vi.advanceTimersByTime(200); await nextTick(); expect(paused()).toBe(false)
    find('暂停滚动')!.click(); await nextTick(); expect(paused()).toBe(true)
    find('继续滚动')!.click(); await nextTick(); expect(paused()).toBe(false)
  })
})
