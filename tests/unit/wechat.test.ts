// @vitest-environment jsdom
/** 微信专项：桥就绪时提前备好音频（静音时不碰、不掐用户的歌）、输入区贴住键盘、其他浏览器一点不变。全程用假件，不出声。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const WECHAT = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 MicroMessenger/8.0.50', SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Safari/604.1'
let contexts = 0
let sound: typeof import('../../src/design-system/sound'), wechat: typeof import('../../src/design-system/wechat')
const session = () => (navigator as unknown as { audioSession: { type: string } }).audioSession.type

async function boot(agent: string) {
  vi.resetModules()
  vi.stubGlobal('navigator', Object.create(null, { userAgent: { value: agent }, audioSession: { value: { type: 'auto' } } }))
  wechat = await import('../../src/design-system/wechat')
  sound = await import('../../src/design-system/sound')
}
/** 每条用例都重新加载模块，上一份挂在页面上的监听要摘干净，否则会替这一份「解锁」 */
let hooks: Array<() => void> = []
for (const target of [window, document]) {
  const add = target.addEventListener.bind(target)
  target.addEventListener = ((type: string, fn: EventListener, options?: object) => { hooks.push(() => target.removeEventListener(type, fn, options)); add(type, fn, options) }) as never
}
const ready = () => document.dispatchEvent(new Event('WeixinJSBridgeReady'))

beforeEach(() => {
  localStorage.clear()
  contexts = 0
  const node = () => ({ connect: (n: unknown) => n, gain: { value: 0, setTargetAtTime() {} } })
  vi.stubGlobal('AudioContext', class { state = 'running'; destination = {}; onstatechange = null; resume = async () => {}; createDynamicsCompressor = node; createGain = node; constructor() { contexts++ } })
})
afterEach(() => { hooks.forEach((off) => off()); hooks = []; vi.unstubAllGlobals(); Reflect.deleteProperty(window, 'WeixinJSBridge'); document.body.replaceChildren() })

describe('音频解锁', () => {
  it('桥就绪就备好，但先不声明要出声；第一次触摸后照常声明', async () => {
    await boot(WECHAT)
    sound.installSoundUnlock()
    expect(contexts).toBe(0)
    ready()
    expect(contexts).toBe(1)
    expect(session()).toBe('auto')
    window.dispatchEvent(new Event('pointerdown'))
    expect(contexts).toBe(1)
    expect(session()).toBe('playback')
  })
  it('装得晚了、桥早已就绪，也能备好', async () => {
    Object.assign(window, { WeixinJSBridge: {} })
    await boot(WECHAT)
    sound.installSoundUnlock()
    expect(contexts).toBe(1)
  })
  it('音效关着时什么都不碰', async () => {
    localStorage.setItem('afu_sound', 'off')
    await boot(WECHAT)
    sound.installSoundUnlock(); ready()
    expect(contexts).toBe(0)
    expect(session()).toBe('auto')
  })
  it('其他浏览器仍然等第一次触摸', async () => {
    await boot(SAFARI)
    sound.installSoundUnlock(); ready()
    expect(contexts).toBe(0)
    window.dispatchEvent(new Event('pointerdown'))
    expect(contexts).toBe(1)
    expect(session()).toBe('playback')
  })
})

describe('输入区贴住键盘', () => {
  /** 手机屏高 700，输入区底边在 640（下面是底栏），键盘弹起后可视高度剩 400 */
  function phone() {
    const view = Object.assign(new EventTarget(), { height: 700, offsetTop: 0 })
    vi.stubGlobal('visualViewport', view)
    window.visualViewport = view as never
    vi.stubGlobal('requestAnimationFrame', (run: () => void) => { run(); return 1 })
    vi.stubGlobal('cancelAnimationFrame', () => {})
    const scrollTo = vi.fn(() => { view.offsetTop = 0 })
    vi.stubGlobal('scrollTo', scrollTo)
    const foot = document.body.appendChild(document.createElement('div')), input = foot.appendChild(document.createElement('textarea'))
    foot.getBoundingClientRect = () => ({ bottom: 640 - (parseFloat(foot.style.marginBottom) || 0) }) as DOMRect
    return { view, foot, input, scrollTo, keyboard(height: number, pushed = 0) { view.height = height; view.offsetTop = pushed; view.dispatchEvent(new Event('resize')) } }
  }
  it('键盘弹起垫高、被系统推上去的页面放回原位，收起后还原', async () => {
    await boot(WECHAT)
    const p = phone(), moved = vi.fn()
    const stop = wechat.liftAboveKeyboard(p.foot, moved)
    p.input.focus()
    expect(p.foot.style.marginBottom).toBe('')
    p.keyboard(400, 120)
    expect(p.scrollTo).toHaveBeenCalledWith(0, 0)
    p.view.dispatchEvent(new Event('scroll'))
    expect(p.foot.style.marginBottom).toBe('240px')
    p.keyboard(400)
    expect(p.foot.style.marginBottom).toBe('240px') // 量的时候扣掉了已经垫的，不会越垫越高
    p.keyboard(700)
    expect(p.foot.style.marginBottom).toBe('')
    expect(moved).toHaveBeenCalled()
    p.keyboard(400); p.input.blur()
    expect(p.foot.style.marginBottom).toBe('')
    stop(); p.input.focus(); p.keyboard(400)
    expect(p.foot.style.marginBottom).toBe('')
  })
  it('安卓微信直接缩短页面：量出来不差，不重复垫', async () => {
    await boot(WECHAT)
    const p = phone()
    wechat.liftAboveKeyboard(p.foot, () => {})
    p.foot.getBoundingClientRect = () => ({ bottom: 400 }) as DOMRect
    p.input.focus(); p.keyboard(400)
    expect(p.foot.style.marginBottom).toBe('')
  })
  it('其他浏览器不监听、不改动', async () => {
    await boot(SAFARI)
    const p = phone(), listen = vi.spyOn(p.view, 'addEventListener')
    wechat.liftAboveKeyboard(p.foot, () => {})
    wechat.installWeChat()
    p.input.focus(); p.keyboard(400, 120)
    expect(listen).not.toHaveBeenCalled()
    expect(p.foot.style.marginBottom).toBe('')
    expect(p.scrollTo).not.toHaveBeenCalled()
  })
})

describe('长按能存的图片', () => {
  it('微信里给 data: 地址，其他浏览器仍是 blob:', async () => {
    URL.createObjectURL = () => 'blob:x'
    await boot(WECHAT)
    expect(await wechat.imageUrl(new Blob(['a'], { type: 'image/png' }))).toBe('data:image/png;base64,YQ==')
    await boot(SAFARI)
    expect(await wechat.imageUrl(new Blob(['a']))).toBe('blob:x')
  })
})

describe('长按存图', () => {
  const picture = () => new Blob(['x'], { type: 'image/png' })
  it('微信里不走下载，把图交给外壳摊开', async () => {
    await boot(WECHAT)
    expect(await wechat.holdToSave(picture(), '海报.png')).toBe(true)
    expect(wechat.heldPicture.value).toMatchObject({ name: '海报.png', src: expect.stringMatching(/^data:image\/png/) })
  })
  it('其他浏览器照常下载，不弹任何东西', async () => {
    await boot(SAFARI)
    expect(await wechat.holdToSave(picture(), '海报.png')).toBe(false)
    expect(wechat.heldPicture.value).toBeNull()
  })
})
