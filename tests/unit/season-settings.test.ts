// @vitest-environment jsdom
/** 设置里的季节：平时只有管理员多一个「过年」；过年那几天谁都换不了；快速跳转里也不列换季。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, type App } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

vi.hoisted(() => { Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) }) })
vi.mock('../../src/design-system/sound', () => ({ play: () => {}, vibrate: () => {}, soundOn: { value: false }, duck: () => {}, audioContext: () => null }))
let app: App | null = null
const flush = async () => { for (let i = 0; i < 6; i++) await nextTick() }
const options = () => [...document.querySelectorAll('[aria-label="季节"] button')].map((b) => b.textContent!.trim())
async function open(day: string, admin: boolean, view = 'settings/SettingsDialog') {
  vi.resetModules()
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(`${day}T12:00:00`))
  const s = await import('../../src/design-system/season')
  s.canRehearse.value = admin
  const pinia = createPinia(); setActivePinia(pinia)
  const View = view === 'settings/SettingsDialog' ? (await import('../../src/components/settings/SettingsDialog.vue')).default : (await import('../../src/components/shell/CommandPalette.vue')).default
  app = createApp({ render: () => h(View as never, { open: true }) }).use(pinia).use(createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { render: () => null } }] }))
  app.mount(document.body.appendChild(document.createElement('div')))
  await flush()
  return s
}
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); Element.prototype.scrollIntoView = () => {} })
afterEach(() => { app?.unmount(); app = null; vi.useRealTimers(); document.body.replaceChildren() })

it('平时：普通用户没有「过年」，管理员有，选了就试穿，再选别的就脱下', async () => {
  await open('2026-12-25', false)
  expect(options()).toEqual(['跟月份', '春', '夏', '秋', '冬', '关闭'])
  app!.unmount(); document.body.replaceChildren()
  const s = await open('2026-12-25', true), click = async (name: string) => { [...document.querySelectorAll<HTMLElement>('[aria-label="季节"] button')].find((b) => b.textContent!.trim() === name)!.click(); await flush() }
  expect(options().at(-1)).toBe('过年')
  await click('过年')
  expect([s.skin.value, document.querySelector('[aria-label="季节"] [aria-checked="true"]')!.textContent!.trim()]).toEqual(['eve', '过年'])
  expect(document.body.textContent).toContain('只有你看得到')
  await click('秋')
  expect([s.skin.value, s.rehearsing.value]).toEqual(['autumn', false])
})
it('过年那几天：管理员和普通用户都没有季节可选，写明过完年再换回去', async () => {
  for (const admin of [false, true]) {
    await open('2027-02-08', admin)
    expect(options()).toEqual([])
    expect(document.body.textContent).toContain('过完年自动换回你原来选的')
    app!.unmount(); document.body.replaceChildren()
  }
})
it('快速跳转：平时能换季，过年那几天不列出来', async () => {
  const labels = () => document.querySelector('#palette-list')!.textContent!, search = async () => { const input = document.querySelector<HTMLInputElement>('input')!; input.value = '季节'; input.dispatchEvent(new Event('input', { bubbles: true })); await flush() }
  await open('2026-12-25', false, 'palette'); await search()
  expect(labels()).toContain('换成春季')
  app!.unmount(); document.body.replaceChildren()
  await open('2027-02-08', true, 'palette'); await search()
  expect(document.body.textContent).not.toMatch(/换成.季|季节跟随月份/)
})
