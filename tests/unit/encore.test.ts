// @vitest-environment jsdom
/** 再来一局：换上新的一局以后，界面要听新的那一局；上一局没放完的结算不能弹到新局里。 */
import { createPinia } from 'pinia'
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, onBeforeUnmount, shallowReactive, shallowRef, type App } from 'vue'

vi.hoisted(() => { Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) }) })
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: () => {}, playAt: () => {}, vibrate: () => {} }))
vi.mock('vue-router', () => ({ onBeforeRouteLeave() {}, onBeforeRouteUpdate() {}, useRouter: () => ({ push() {} }), useRoute: () => ({ path: '/' }) }))

let app: App | null = null
const settle = async () => { for (let i = 0; i < 6; i++) await nextTick() }
afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren(); vi.useRealTimers() })

it('第二局的动画和音效照常有；上一局的结算不会中途弹出来', async () => {
  vi.useFakeTimers()
  const { gameById } = await import('../../src/games/catalog'), { default: GameTable } = await import('../../src/components/games/GameTable.vue')
  const players = ['我', '小麦'].map((name, seat) => ({ seat, id: `l${seat}`, name, kind: seat ? 'ai' : 'human', avatar: null, connected: true, autopilot: false }))
  const deal = () => { const ears = new Set<unknown>(); return Object.assign(shallowReactive({ mode: 'local', state: { a: 1 }, epoch: 0, thinking: null, active: [] as number[], isMyTurn: false, busy: false, mySeat: 0, result: null as unknown, players, onEvents: (fn: unknown) => { ears.add(fn); return () => ears.delete(fn) } }), { ears }) }
  const first = deal(), second = deal(), now = shallowRef(first)
  const Board = defineComponent({ props: ['session', 'conn'], setup(p) { onBeforeUnmount(p.session.onEvents(() => {})); return () => h('i') } })
  app = createApp({ render: () => h(GameTable as never, { meta: gameById('gomoku'), module: { engine: {}, outro: 5000 }, view: Board, session: now.value, conn: null }) })
  app.use(createPinia()).mount(document.body.appendChild(document.createElement('div')))
  await settle()
  expect(first.ears.size).toBe(1)
  first.result = { winners: [1], reason: '' }; await settle()
  now.value = second; await settle()
  expect([first.ears.size, second.ears.size]).toEqual([0, 1])
  await vi.advanceTimersByTimeAsync(6000); await settle()
  expect(document.querySelector('.bill')).toBeNull()
})
