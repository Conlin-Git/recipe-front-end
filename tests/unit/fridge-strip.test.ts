// @vitest-environment jsdom
/** 首页冰箱门：几张才滚、排几遍、未登录看示例、点赞的乐观更新与回滚、手指拨动和松手续播。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive } from 'vue'

const m = vi.hoisted(() => ({ get: vi.fn(), like: vi.fn(), push: vi.fn(), login: vi.fn(), error: vi.fn(), create: vi.fn(), calm: false, auth: { token: 't', isLoggedIn: true } }))
vi.mock('../../src/api/life', () => ({ getFeaturedNotes: m.get, likeNote: m.like, createNote: m.create, createVoiceNote: vi.fn() }))
vi.mock('../../src/design-system/sound', () => ({ play: () => {}, vibrate: () => {}, audioContext: () => ({}), duck: () => {} }))
vi.mock('../../src/composables/useToast', () => ({ toast: { error: m.error, success: () => {} } }))
vi.mock('../../src/composables/useAchievements', () => ({ announceUnlocked: () => {}, trackAct: () => {} }))
vi.mock('../../src/stores/ui', () => ({ useUiStore: () => ({ requireLogin: m.login }) }))
vi.mock('../../src/stores/auth', () => ({ useAuthStore: () => m.auth }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: m.push }) }))
vi.stubGlobal('matchMedia', () => ({ matches: m.calm, addEventListener: () => {}, removeEventListener: () => {} }))
const { default: FridgeStrip } = await import('../../src/components/home/FridgeStrip.vue')

const note = (id: number, over = {}) => ({ id, text: `便条${id}`, color: 'pink', emoji: '', rotate: 9, likes: 0, liked: false, author: '阿福', created_at: '2026-12-24T10:00:00', ...over })
const settle = async () => { for (let i = 0; i < 5; i++) { await Promise.resolve(); await nextTick() } }
let app: ReturnType<typeof createApp> | null = null
async function mount(count: number) {
  m.get.mockResolvedValue({ total: count + 20, notes: Array.from({ length: count }, (_, i) => note(i + 1)) })
  app = createApp({ render: () => h(FridgeStrip) })
  app.mount(document.body.appendChild(document.createElement('div')))
  await settle()
}
const lanes = () => [...document.querySelectorAll('.track ul')].map((ul) => ul.querySelectorAll('.note').length)
const find = (label: string) => [...document.querySelectorAll('button')].find((b) => (b.textContent + (b.ariaLabel ?? b.getAttribute('aria-label') ?? '')).includes(label))
beforeEach(() => { m.auth = reactive({ token: 't', isLoggedIn: true }); m.calm = false; for (const f of [m.get, m.like, m.push, m.login, m.error, m.create]) f.mockReset() })
afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren(); vi.useRealTimers() })

describe('排布', () => {
  it.each([[3, [3], false], [4, [8, 8], true], [6, [6, 6], true], [16, [16, 16], true]])('%i 张', async (count, expected, rolling) => {
    await mount(count)
    expect(lanes()).toEqual(expected)
    expect(!!document.querySelector('.rolling')).toBe(rolling)
    expect(!!document.querySelector('.add')).toBe(!rolling) // 不滚动时末尾有「来贴一张」
    if (rolling) expect(document.querySelector<HTMLElement>('.track')!.style.getPropertyValue('--time')).toBe(`${(expected as number[])[0]! * 4.5}s`)
    // 重复的不再让键盘走第二遍
    expect([...document.querySelectorAll('.heart')].filter((b) => b.getAttribute('tabindex') !== '-1')).toHaveLength(count)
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
    expect(document.querySelector('.heart')).toBeNull()
    find('登录后看大家的留言')!.click()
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
})

describe('互动', () => {
  const hearts = (id: number) => [...document.querySelectorAll('.note')].filter((el) => el.querySelector('p')!.textContent === `便条${id}`).map((el) => el.querySelector('.heart')!)
  it('点赞立即生效，两份一起变；失败退回并提示', async () => {
    await mount(6)
    m.like.mockResolvedValue({ liked: true, likes: 3 })
    ;(hearts(2)[1] as HTMLButtonElement).click(); await nextTick()
    expect(hearts(2).map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'true'])
    await settle()
    expect(hearts(2)[0]!.textContent).toContain('3')
    m.like.mockRejectedValue(new Error('便条不在了'))
    ;(hearts(4)[0] as HTMLButtonElement).click(); await settle()
    expect(hearts(4)[0]!.getAttribute('aria-pressed')).toBe('false')
    expect(m.error).toHaveBeenCalledWith('便条不在了')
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
