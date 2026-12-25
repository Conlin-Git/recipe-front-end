// @vitest-environment jsdom
/** 按「前进」被拦下时，路由会自己退回原处：不能当成人按了返回，把刚弹出来的询问关掉。单独一个文件：同一条浏览历史上只能有一个路由在听。 */
import { createPinia, setActivePinia } from 'pinia'
import { expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref, type Component } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'

vi.hoisted(() => {
  Object.assign(globalThis, {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} }, IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
  })
  Element.prototype.scrollTo = (() => {}) as never
  HTMLCanvasElement.prototype.getContext = (() => null) as never
})
const settle = async (n = 12) => { for (let i = 0; i < n; i++) { await new Promise((r) => setTimeout(r, 5)); await nextTick() } }
const dialogs = () => [...document.querySelectorAll('.overlay:not(.dialog-leave-active) [role=dialog] h2')].map((el) => el.textContent)
const EMPTY: Array<[RegExp, unknown]> = [[/life\/today/, { rooms: 0, wordle_done: false, note: '' }], [/notes\/featured/, { total: 0, notes: [] }], [/users\/me$/, { id: 7, username: 'u' }], [/zines|volunteers|conversations|achievements|tickets/, []]]

it('离开前要先问的页面、要登录的页面：询问都还在，地址和页面对得上；之后按返回照样先关它', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify({ code: 0, data: EMPTY.find(([at]) => at.test(url))?.[1] ?? null }))))
  localStorage.setItem('recipe_token', `h.${btoa(JSON.stringify({ sub: '7', exp: Math.floor(Date.now() / 1000) + 86400 }))}.s`)
  const pinia = createPinia(); setActivePinia(pinia)
  const { router } = await import('../../src/router'), Shell = (await import('../../src/components/shell/AppShell.vue')).default as Component, BaseDialog = (await import('../../src/components/common/BaseDialog.vue')).default
  const asking = ref(false); let ask = false
  router.addRoute({ path: '/desk', component: { setup() { onBeforeRouteLeave(() => { if (!ask) return; asking.value = true; return false }); return () => h(BaseDialog, { open: asking.value, title: '离开吗', onClose: () => { asking.value = false } }) } } })
  await router.replace('/')
  const app = createApp({ render: () => h(Shell) }).use(pinia).use(router)
  app.mount(document.body.appendChild(document.createElement('div')))
  const at = () => [router.currentRoute.value.path, location.pathname], back = async () => { history.back(); await settle(30) }
  const { useUiStore } = await import('../../src/stores/ui'), { useAuthStore } = await import('../../src/stores/auth'), ui = useUiStore(), auth = useAuthStore()
  await settle()

  await router.push('/desk'); await router.push('/kitchen'); await settle(); await back()
  ask = true
  history.forward(); await settle(40)
  expect([dialogs(), at()]).toEqual([['离开吗'], ['/desk', '/desk']])
  await back()
  expect([dialogs(), at()]).toEqual([[], ['/desk', '/desk']])

  ask = false
  await router.push('/'); await settle()
  ui.requireLogin(); await vi.waitFor(() => expect(dialogs()).toHaveLength(1), 4000) // 登录框的代码先下好
  ui.authOpen = false; await settle(30)
  await router.push('/kitchen'); await settle(); await back()
  auth.logout(); await settle()
  history.forward(); await settle(60)
  expect([dialogs().length, at()]).toEqual([1, ['/', '/']])
  app.unmount()
}, 30_000)
