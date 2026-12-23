// @vitest-environment jsdom
/** 已修复问题的回归用例：画布双击复位、行动代号游客鉴权。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import PanZoom from '../../src/components/games/PanZoom.vue'
import codenames from '../../src/games/codenames'
import { engine } from '../../src/games/codenames/engine'
import { start } from './helpers'

describe('PanZoom 双击复位', () => {
  const size = { width: 400, height: 400 }
  let app: ReturnType<typeof createApp>
  let box: HTMLElement
  let time = 1000
  beforeEach(async () => {
    vi.stubGlobal('ResizeObserver', class {
      private readonly run: (entries: unknown[]) => void
      constructor(run: (entries: unknown[]) => void) { this.run = run }
      observe() { this.run([{ contentRect: size }]) }
      disconnect() {}
    })
    const host = document.body.appendChild(document.createElement('div'))
    app = createApp({ render: () => h(PanZoom, { width: 200, height: 200, padding: 0 }, () => [h('i', { class: 'blank' }), h('button', { class: 'cell' }), h('svg', { class: 'live', 'data-tap': '' })]) })
    app.mount(host)
    await nextTick()
    box = host.querySelector('.pz')!
    time += 5000
  })
  afterEach(() => { app.unmount(); document.body.innerHTML = ''; vi.unstubAllGlobals() })
  const scale = () => Number(/scale\(([\d.]+)/.exec(box.querySelector<HTMLElement>('.stage')!.style.transform)![1])
  async function zoom() { box.dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, deltaY: -60, cancelable: true, clientX: 200, clientY: 200 })); await nextTick() }
  async function tap(selector: string, after = 100, x = 50) {
    time += after
    const e = new MouseEvent('click', { bubbles: true, clientX: x, clientY: 50 })
    Object.defineProperty(e, 'timeStamp', { value: time })
    box.querySelector(selector)!.dispatchEvent(e)
    await nextTick()
  }
  it('空白处连点两下回到完整视野', async () => {
    expect(scale()).toBe(2)
    await zoom()
    expect(scale()).toBeGreaterThan(2.5)
    await tap('.blank')
    expect(scale()).toBeGreaterThan(2.5)
    await tap('.blank')
    expect(scale()).toBe(2)
  })
  it('间隔太久或位置太远都不算双击', async () => {
    await zoom()
    await tap('.blank'); await tap('.blank', 600); await tap('.blank', 100, 120)
    expect(scale()).toBeGreaterThan(2.5)
  })
  it('在可点的格子上连点是确认操作，视野不动；落子后紧接着的一下也不动', async () => {
    await zoom()
    for (const cell of ['.cell', '.live']) { await tap(cell, 900); await tap(cell); await tap('.blank') }
    await tap('.cell', 900); await tap('.blank')
    expect(scale()).toBeGreaterThan(2.5)
  })
})

describe('行动代号的大模型 AI', () => {
  const state = start(engine, 4, {}, 1).state
  const fetchMock = vi.fn(async (..._args: unknown[]) => new Response(JSON.stringify({ code: 0, data: { clue: 'zebra', count: 2 }, msg: '' })))
  beforeEach(() => { setActivePinia(createPinia()); localStorage.clear(); fetchMock.mockClear(); vi.stubGlobal('fetch', fetchMock) })
  afterEach(() => { vi.unstubAllGlobals(); history.replaceState(null, '', '/') })
  const auth = () => new Headers((fetchMock.mock.calls[0]![1] as RequestInit).headers).get('Authorization')

  it('游客房主用房间凭证调用', async () => {
    history.replaceState(null, '', '/games/codenames?room=ABC234')
    localStorage.setItem('afu_guest_ABC234', 'guest-token')
    expect(await codenames.remoteAi(state, 0)).toEqual({ type: 'clue', word: 'zebra', count: 2 })
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/v1/party/codenames/clue')
    expect(auth()).toBe('Bearer guest-token')
  })
  it('没有任何凭证时不发请求，直接交给本地 AI', async () => {
    await expect(codenames.remoteAi(state, 0)).rejects.toThrow('未登录')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
