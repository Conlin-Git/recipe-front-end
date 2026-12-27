// @vitest-environment jsdom
/** 开局页：手机上房规多的收进弹窗、榜单收成按钮；电脑上照旧摊开。改过的房规要带进对局。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, type App } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

const m = vi.hoisted(() => { const s = { phone: true }; Object.assign(globalThis, { matchMedia: (q: string) => ({ matches: s.phone && q.includes('max-width'), addEventListener() {}, removeEventListener() {} }) }); return s })
vi.mock('../../src/design-system/sound', () => ({ play: () => {}, vibrate: () => {} }))
vi.mock('../../src/components/games/GameLeaderboard.vue', () => ({ default: { props: ['open', 'card', 'meta'], render() { return h('i', { class: 'lb', 'data-card': String(!!(this as unknown as { card?: unknown }).card || (this as unknown as { card?: unknown }).card === ''), 'data-open': String(!!(this as unknown as { open?: boolean }).open) }) } } }))

let app: App | null = null
const flush = async () => { for (let i = 0; i < 10; i++) { await Promise.resolve(); await nextTick() } }
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)
const button = (t: string) => [...document.querySelectorAll('button')].find((b) => b.textContent!.includes(t))
const solo = vi.fn()
async function open(id: string) {
  const [{ default: Setup }, { loadGame }, { gameById }, { useAuthStore }] = await Promise.all([import('../../src/components/games/GameSetup.vue'), import('../../src/games/core/registry'), import('../../src/games/catalog'), import('../../src/stores/auth')])
  const pinia = createPinia(); setActivePinia(pinia); useAuthStore().token = 't'
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { render: () => null } }] }); await router.push('/')
  const module = await loadGame(id)
  app = createApp({ render: () => h(Setup as never, { meta: gameById(id), module, onSolo: solo }) })
  app.use(pinia).use(router).mount(document.body.appendChild(document.createElement('div'))); await flush()
}
beforeEach(() => { m.phone = true; solo.mockReset() })
afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren() })

describe('手机一屏', () => {
  it('房规多的收成一行，改了几条写在上面，改过的带进对局', async () => {
    await open('uno')
    expect([!!$('.options'), $('.house')!.textContent]).toEqual([false, expect.stringContaining('都按默认的')])
    $('.house')!.click(); await flush()
    const first = $<HTMLElement>('[role=dialog] [role=switch]')!, was = first.getAttribute('aria-checked')
    first.click(); await flush()
    button('就这样')!.click(); await flush()
    expect($('.house')!.textContent).toContain('改了 1 条')
    $<HTMLFormElement>('form')!.requestSubmit(); await flush()
    const { loadGame } = await import('../../src/games/core/registry'), module = (await loadGame('uno')) as unknown as { options: Array<{ key: string }> }
    expect(String(solo.mock.calls[0]![0].options[module.options[0]!.key])).not.toBe(was)
  })
  it('榜单收成按钮，点了才打开', async () => {
    await open('uno')
    expect([$('.lb')!.dataset.card, $('.lb')!.dataset.open]).toEqual(['false', 'false'])
    button('榜单')!.click(); await flush()
    expect($('.lb')!.dataset.open).toBe('true')
  })
  it('电脑上房规按基础和扩展分组，榜单保留卡片', async () => {
    m.phone = false
    await open('uno')
    expect([!!$('.house'), $('.lb')!.dataset.card, button('榜单')]).toEqual([true, 'true', undefined])
    $('.house')!.click(); await flush()
    expect([...document.querySelectorAll('.options .option-list h3')].map(t => t.textContent)).toEqual(['基础玩法', '扩展玩法'])
    expect($('[data-option=xDrawChoice]')).toBeTruthy()
    expect($('[data-option=stack]')).toBeTruthy()
  })
})
