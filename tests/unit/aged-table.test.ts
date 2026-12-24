// @vitest-environment jsdom
/** 越玩越旧的桌子：同一账号到哪都长一样、只增不挪、不影响看字；没登录或 0 局什么都不画；空闲时画一次，之后不再动。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive, type App } from 'vue'
import { countOf, HUNDRED, INKS, marksOf, paintAged } from '../../src/components/shell/agedTable'

const getStats = vi.hoisted(() => vi.fn())
const route = vi.hoisted(() => ({ value: null as unknown as { path: string; name: string } }))
vi.mock('../../src/api/rooms', () => ({ getStats }))
vi.mock('vue-router', () => ({ useRoute: () => route.value }))

/** 记下每一笔用的颜色和写的字 */
function pen() {
  const inks: string[] = [], words: string[] = []
  const g = new Proxy({} as Record<string, unknown>, {
    get: (t, k: string) => (k in t ? t[k] : k.startsWith('create') ? () => ({ addColorStop: (_: number, c: string) => inks.push(c) }) : k === 'fillText' ? (text: string) => words.push(text) : () => {}),
    set: (t, k: string, v) => { if (k === 'strokeStyle' || k === 'fillStyle') inks.push(String(v)); t[k] = v; return true },
  })
  return { g: g as unknown as CanvasRenderingContext2D, inks, words }
}

describe('旧痕怎么长', () => {
  it('0 局没有；局数越多越多，300 局封顶；添新的不挪旧的', () => {
    expect(marksOf(7, 0)).toEqual([])
    const few = marksOf(7, 40), many = marksOf(7, 200)
    expect(many.length).toBeGreaterThan(few.length)
    for (const kind of ['ring', 'pencil', 'dent'] as const) expect(many.filter((m) => m.kind === kind).slice(0, countOf(kind, 40))).toEqual(few.filter((m) => m.kind === kind))
    expect(marksOf(7, 9999)).toEqual(marksOf(7, 300))
  })
  it('同一个账号每次都一样，不同账号不一样', () => {
    expect(marksOf(7, 120)).toEqual(marksOf(7, 120))
    expect(marksOf(8, 120)).not.toEqual(marksOf(7, 120))
  })
  it('满一百局才有手写留念', () => {
    const at = (n: number, w = 1280) => { const p = pen(); paintAged(p.g, w, 800, 7, n, false); return p.words.join('') }
    expect([at(HUNDRED - 1), at(HUNDRED), at(HUNDRED, 375)]).toEqual(['', '第一百局留念', '第一百局 留念'])
  })
  it('最深的一笔压在字底下，正文的对比度仍过 4.5，浅色小字最多降一成多', () => {
    const lin = (v: number) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    const lum = ([r, g, b]: number[]) => 0.2126 * lin(r!) + 0.7152 * lin(g!) + 0.0722 * lin(b!)
    const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05) }
    const hex = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))
    for (const [name, canvas, text, faint] of [['light', '#f5efe4', '#63584c', '#988c7d'], ['dark', '#171412', '#a99e90', '#756b5e']] as const) {
      const { ring, ringMax } = INKS[name], over = hex(canvas).map((c, i) => c + (Number(ring.split(',')[i]) - c) * ringMax)
      expect(ratio(hex(text), over), name).toBeGreaterThan(4.5)
      // 直接写在桌面上的浅色小字都在最底下一条，那里的痕迹只有四分之一深
      const soft = hex(canvas).map((c, i) => c + (Number(ring.split(',')[i]) - c) * ringMax * 0.25)
      expect(ratio(hex(faint), soft) / ratio(hex(faint), hex(canvas)), name).toBeGreaterThan(0.9)
    }
    // 真画出来的不超过登记的上限
    for (const dark of [false, true]) {
      const p = pen(), ink = INKS[dark ? 'dark' : 'light']
      paintAged(p.g, 1280, 800, 7, 300, dark)
      const deepest = (rgb: string) => Math.max(...p.inks.filter((c) => c.startsWith(`rgba(${rgb},`)).map((c) => Number(c.slice(0, -1).split(',')[3])))
      expect(deepest(ink.ring)).toBeLessThanOrEqual(ink.ringMax)
      expect(deepest(ink.pencil)).toBeLessThanOrEqual(ink.pencilMax)
      expect(deepest(ink.wood)).toBeLessThanOrEqual(ink.woodMax)
    }
  })
})

describe('什么时候画', () => {
  let app: App | null = null, host: HTMLElement, idles: Array<() => void>, drawn: number, theme: typeof import('../../src/design-system/theme'), auth: ReturnType<typeof import('../../src/stores/auth').useAuthStore>
  const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); await nextTick() }
  const idle = async () => { for (let i = 0; i < 4; i++) { idles.splice(0).forEach((f) => f()); await settle() } }
  const pictures = () => host.querySelectorAll('.aged img').length
  async function open(path: string, plays: number, id = 7) {
    route.value = reactive({ path, name: path === '/games/uno' ? 'game' : 'hub' })
    getStats.mockResolvedValue([{ game: 'uno', mode: 'online', plays }, { game: 'jump', mode: 'solo', plays: plays ? 1 : 0 }])
    const pinia = createPinia()
    setActivePinia(pinia)
    auth = (await import('../../src/stores/auth')).useAuthStore()
    auth.token = id ? 't' : ''
    auth.user = id ? ({ id } as never) : null
    const AgedTable = (await import('../../src/components/shell/AgedTable.vue')).default
    host = document.body.appendChild(document.createElement('div'))
    app = createApp({ render: () => h(AgedTable) })
    app.use(pinia).mount(host)
    await settle()
  }
  beforeEach(async () => {
    vi.useFakeTimers()
    getStats.mockReset()
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }))
    idles = []; drawn = 0
    vi.stubGlobal('requestIdleCallback', (f: () => void) => { idles.push(f); return idles.length })
    vi.stubGlobal('cancelIdleCallback', () => { idles.length = 0 })
    HTMLCanvasElement.prototype.getContext = (() => { drawn++; return pen().g }) as never
    HTMLCanvasElement.prototype.toBlob = (cb: BlobCallback) => cb(new Blob(['x']))
    URL.createObjectURL = () => `blob:${drawn}`
    URL.revokeObjectURL = vi.fn()
    theme = await import('../../src/design-system/theme')
  })
  afterEach(() => { app?.unmount(); app = null; document.body.innerHTML = ''; vi.useRealTimers(); vi.unstubAllGlobals() })

  it('没登录、0 局：不渲染任何东西', async () => {
    await open('/', 0, 0)
    await idle()
    expect([getStats.mock.calls.length, host.querySelectorAll('*').length]).toEqual([0, 0])
    app!.unmount()
    await open('/', 0)
    await idle()
    expect([getStats.mock.calls.length, drawn, host.querySelectorAll('*').length]).toEqual([1, 0, 0])
  })
  it('等到空闲才取局数、才画；画一次之后切换空间不再画', async () => {
    await open('/', 40)
    expect([getStats.mock.calls.length, drawn]).toEqual([0, 0])
    await idle()
    expect([getStats.mock.calls.length, drawn, pictures()]).toEqual([1, 1, 1])
    for (const path of ['/kitchen', '/me', '/study', '/']) { route.value.path = path; await idle() }
    expect([getStats.mock.calls.length, drawn]).toEqual([1, 1])
  })
  it('只在四大空间出现；对局里不取、不画，出来后再取一次局数', async () => {
    await open('/games/uno', 40)
    await idle()
    expect([getStats.mock.calls.length, drawn]).toEqual([0, 0])
    Object.assign(route.value, { path: '/games', name: 'games' })
    await idle()
    expect([getStats.mock.calls.length, drawn]).toEqual([1, 1])
    Object.assign(route.value, { path: '/games/uno', name: 'game' })
    await idle()
    expect(host.querySelector<HTMLElement>('.aged')!.style.display).toBe('none')
    getStats.mockResolvedValue([{ game: 'uno', mode: 'online', plays: 60 }])
    Object.assign(route.value, { path: '/games', name: 'games' })
    await idle()
    expect([getStats.mock.calls.length, drawn]).toEqual([2, 2])
    expect(host.querySelector<HTMLElement>('.aged')!.style.display).toBe('')
  })
  it('换明暗重画；弹出键盘只变矮时不动，变宽才重画', async () => {
    await open('/', 40)
    await idle()
    theme.toggleTheme()
    await idle()
    expect(drawn).toBe(2)
    const resize = async (w: number, hgt: number) => { Object.assign(window, { innerWidth: w, innerHeight: hgt }); dispatchEvent(new Event('resize')); vi.advanceTimersByTime(400); await idle() }
    const { innerWidth: w, innerHeight: hgt } = window
    await resize(w, hgt - 300)
    expect(drawn).toBe(2)
    await resize(w + 200, hgt)
    expect(drawn).toBe(3)
    theme.toggleTheme()
  })
  it('换账号马上撤掉上一位的桌面', async () => {
    await open('/', 40)
    await idle()
    auth.user = { id: 9 } as never
    await settle()
    expect(host.querySelector('.aged')).toBeNull()
    await idle()
    expect([getStats.mock.calls.length, pictures()]).toEqual([2, 1])
  })
})
