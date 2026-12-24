// @vitest-environment jsdom
/** 自带界面的联机游戏（掌机、放映室）也能语音：入口在顶栏，互动转盘里屏蔽谁，语音也一起不听。不连服务器、不碰麦克风。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import type { SocialRoom } from '../../src/games/social/social'
import type { VoiceRoom } from '../../src/games/core/voice'

const made = vi.hoisted(() => ({ conns: [] as Array<{ room: { info: { voice: unknown } } }>, voice: true }))
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: () => {}, vibrate: () => {} }))
vi.mock('../../src/api/rooms', () => ({ previewRoom: async (code: string) => ({ code, kind: location.hash.slice(1), hasPassword: false }), createRoom: vi.fn(), getVoiceToken: vi.fn() }))
vi.mock('../../src/games/social/InteractionStage.vue', () => ({ __esModule: true, default: { render: () => null } }))
vi.mock('../../src/games/social/RoomSocialDock.vue', async () => {
  const { h } = await import('vue')
  return { __esModule: true, default: { props: ['social'], setup: (p: { social: SocialRoom }) => () => h('button', { id: 'block', onClick: () => p.social.toggleMute('u:2') }) } }
})
vi.mock('../../src/games/core/connection', async () => {
  const { reactive } = await import('vue')
  return { RoomConnection: class {
    code: string; chat: unknown[] = []; status = reactive({ phase: 'open', fatal: false, error: '' }); isHost = true; mySeat = 0
    room = reactive({ you: 'u:1', info: { code: 'ABCDEF', host: 'u:1', status: 'playing', options: {}, spectators: [], voice: { enabled: made.voice, open: false, muted: [] },
      seats: [1, 2].map((n) => ({ seat: n - 1, id: `u:${n}`, kind: 'human', name: `P${n}`, avatar: null, connected: true })) } })
    constructor(code: string) { this.code = code; made.conns.push(this as never) }
    on() { return () => {} } onRelay() { return () => {} } relay() { return true } send() { return true } now() { return 0 } dispose() {}
    token() { return 't' }
  } }
})

const settle = async () => { for (let i = 0; i < 5; i++) { await new Promise((r) => setTimeout(r, 0)); await nextTick() } }
/** 界面是异步加载的，第一次跑要现编译：等它出现，不猜时间 */
const appear = <T extends Element>(selector: string) => vi.waitFor(() => { const el = document.querySelector<T>(selector); if (!el) throw new Error(`没有出现 ${selector}`); return el }, { timeout: 8000, interval: 5 })
let app: ReturnType<typeof createApp> | null = null
beforeEach(() => { HTMLMediaElement.prototype.load = () => {}; HTMLMediaElement.prototype.pause = () => {}; HTMLMediaElement.prototype.play = async () => {} })
afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren(); localStorage.clear(); made.conns.length = 0; made.voice = true })

async function enter(kind: string) {
  location.hash = kind
  localStorage.setItem('afu_guest_ABCDEF', 'guest')
  const { VoiceRoom } = await import('../../src/games/core/voice'), blocked = vi.spyOn(VoiceRoom.prototype, 'setBlocked')
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/games/:kind', name: 'game', component: () => import('../../src/views/games/GamePage.vue') }, { path: '/:any(.*)*', component: { render: () => null } }] })
  await router.push(`/games/${kind}?room=ABCDEF`)
  const pinia = createPinia(); setActivePinia(pinia)
  app = createApp({ render: () => h(RouterView) })
  app.use(pinia).use(router).mount(document.body.appendChild(document.createElement('div')))
  await appear('header')
  return blocked
}

describe.each(['nes', 'watch'])('%s 房间', (kind) => {
  it('顶栏有语音入口；转盘里屏蔽谁，语音也跟着不听、恢复', async () => {
    const blocked = await enter(kind)
    expect(document.querySelectorAll('header [aria-label="加入语音"]')).toHaveLength(1)
    const block = await appear<HTMLButtonElement>('#block')
    block.click(); block.click()
    expect(blocked.mock.calls).toEqual([['u:2', true], ['u:2', false]])
  })
  it('服务器没开语音时没有入口；中途恢复后自动出现，之前屏蔽的人仍然不听', async () => {
    made.voice = false
    const blocked = await enter(kind)
    const block = await appear<HTMLButtonElement>('#block')
    expect(document.querySelector('[aria-label="加入语音"]')).toBeNull()
    block.click()
    expect(blocked).not.toHaveBeenCalled()
    const room = made.conns[0]!.room
    room.info = { ...room.info, voice: { enabled: true, open: false, muted: [] } }
    await settle()
    expect(document.querySelectorAll('header [aria-label="加入语音"]')).toHaveLength(1)
    expect(blocked.mock.calls).toEqual([['u:2', true]])
    room.info = { ...room.info, voice: { enabled: false, open: false, muted: [] } }
    await settle()
    expect(document.querySelector('[aria-label="加入语音"]')).toBeNull()
  })
})

describe('放映室的空格键', () => {
  it('按住空格说话时不会顺带播放或暂停；没在用语音时空格照常控制影片', async () => {
    const { WatchSync } = await import('../../src/games/watch/sync'), update = vi.spyOn(WatchSync.prototype, 'update')
    const voice = { state: reactive({ phase: 'on', allowed: true, muted: true, ptt: true, holding: false, retrying: false, opening: false, denoise: false, speaking: false, quality: null }), peers: new Map(), isHost: true, openFloor: false, seated: true, silenced: () => false, hold: vi.fn(), setPtt() {} }
    const View = (await import('../../src/games/watch/View.vue')).default, { RoomConnection } = await import('../../src/games/core/connection'), { gameById } = await import('../../src/games/catalog')
    const conn = new RoomConnection('ABCDEF', () => 't', ''), rules = (await import('../../src/games/watch/index')).default.rules
    app = createApp({ render: () => h(View, { conn, meta: gameById('watch')!, rules, voice: voice as unknown as VoiceRoom }) })
    app.use(createPinia()).mount(document.body.appendChild(document.createElement('div')))
    // 先放一个链接，空格才有东西可控制
    const input = await appear<HTMLInputElement>('.pick form input')
    input.value = 'https://example.com/a.mp4'; input.dispatchEvent(new Event('input')); await nextTick()
    document.querySelector('.pick form')!.dispatchEvent(new Event('submit', { cancelable: true })); await settle()
    const video = document.querySelector('video')!
    Object.defineProperty(video, 'readyState', { configurable: true, value: 4 }); update.mockClear()
    const space = () => { const e = new KeyboardEvent('keydown', { code: 'Space', bubbles: true, cancelable: true }); document.body.dispatchEvent(e) }
    space(); await settle()
    expect(voice.hold).toHaveBeenLastCalledWith(true)
    expect(update).not.toHaveBeenCalled()
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); voice.state.ptt = false
    space(); await settle()
    expect(update).toHaveBeenCalled()
  })
})
