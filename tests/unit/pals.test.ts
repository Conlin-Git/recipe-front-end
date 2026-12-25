// @vitest-environment jsdom
/** AI 牌友：十个人各有样子和台词；插话的时机、次数、安静档；同一个名字在哪儿都是同一张脸。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia } from 'pinia'
import { createApp, defineComponent, h, nextTick, reactive, shallowReactive, type App } from 'vue'

vi.hoisted(() => { Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) }) })
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: () => {}, playAt: () => {}, vibrate: () => {} }))
vi.mock('vue-router', () => ({ onBeforeRouteLeave() {}, onBeforeRouteUpdate() {}, useRouter: () => ({ push() {} }), useRoute: () => ({ path: '/' }) }))
import PlayerFace from '../../src/components/games/PlayerFace.vue'
import { palSvg } from '../../src/components/games/palArt'
import { setLively } from '../../src/design-system/lively'
import { PAL_NAMES, palName, PALS } from '../../src/games/pals'
import { usePalTalk, type PalLine } from '../../src/games/palTalk'
import type { GameSession } from '../../src/games/core/types'

let app: App | null = null
const settle = async () => { for (let i = 0; i < 6; i++) await nextTick() }
afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren(); vi.useRealTimers(); setLively('normal'); localStorage.clear() })

describe('样子', () => {
  it('十个名字都有画、有脾气，四种表情各不相同，图形里没有脚本和外链', () => {
    expect(PAL_NAMES).toHaveLength(10)
    const seen = new Set<string>()
    for (const name of PAL_NAMES) for (const mood of ['calm', 'think', 'win', 'lose'] as const) { const art = palSvg(name, mood); expect(art).not.toMatch(/script|href|url\(|on\w+=/); seen.add(art) }
    expect(seen.size).toBe(40)
    for (const p of Object.values(PALS)) expect([p.trait, ...p.up, ...p.down, ...p.win, ...p.lose].every((t) => t.length > 1 && t.length <= 16)).toBe(true)
    expect([palName(0), palName(10), palName(-1)]).toEqual([PAL_NAMES[0], PAL_NAMES[0], PAL_NAMES[9]])
  })
  it('只有 AI 用牌友的脸：真人叫小麦、AI 用了名单外的名字，都还是原来的头像', async () => {
    const list = [{ kind: 'ai', name: '小麦' }, { ai: true, name: '布丁' }, { kind: 'human', name: '小麦' }, { kind: 'ai', name: 'toString' }, null]
    app = createApp({ render: () => list.map((player) => h('p', h(PlayerFace, { player: player as never }))) })
    app.mount(document.body.appendChild(document.createElement('div')))
    await settle()
    expect([...document.querySelectorAll('p')].map((p) => !!p.querySelector('.pal'))).toEqual([true, true, false, false, false])
  })
})

describe('插话', () => {
  const human = { kind: 'human', name: '我' }, ai = (name: string) => ({ kind: 'ai', name })
  const session = reactive({ mode: 'local', result: null as unknown, players: [] as unknown[] }), scores = reactive<{ v: Record<number, number | string> | undefined }>({ v: undefined })
  let said: { value: PalLine | null }
  async function open(kind = 'azul') {
    Object.assign(session, { mode: 'local', result: null, players: [human, ai('小麦'), ai('布丁')].map((p, seat) => ({ ...p, seat })) })
    scores.v = { 0: 0, 1: 0, 2: 0 }
    app = createApp(defineComponent({ setup() { said = usePalTalk(() => kind, () => session as unknown as GameSession, () => scores.v); return () => null } }))
    app.mount(document.body.appendChild(document.createElement('div')))
    await settle()
  }
  const score = async (...v: Array<number | string>) => { scores.v = { ...v }; await settle(); await vi.advanceTimersByTimeAsync(600) }
  beforeEach(() => { vi.useFakeTimers() })

  it('第一次有人领先不说；反超的说得意的，被真人反超的说泄气的；三秒收起', async () => {
    await open()
    await score(5, 0, 0)
    expect(said.value).toBeNull()
    await score(5, 8, 0)
    expect(said.value).toEqual({ seat: 1, text: PALS.小麦!.up[0], glad: true })
    await vi.advanceTimersByTimeAsync(3300)
    expect(said.value).toBeNull()
    await vi.advanceTimersByTimeAsync(30_000)
    await score(12, 8, 0)
    expect(said.value).toEqual({ seat: 1, text: PALS.小麦!.down[0], glad: false })
  })
  it('打的过程中最多两句、隔半分钟；结束再说一句；并列和非数字分数不说', async () => {
    await open()
    let count = 0
    for (let i = 1; i <= 8; i++) { await score(i % 2 ? i * 10 : 0, i % 2 ? 0 : i * 10, 0); if (said.value) count++; await vi.advanceTimersByTimeAsync(i > 4 ? 31_000 : 4000) }
    expect(count).toBe(2)
    await score(5, 5, 0); expect(said.value).toBeNull()
    await score('7张', '3张', '1张'); expect(said.value).toBeNull()
    session.result = { winners: [2] }; await settle()
    expect(said.value).toEqual({ seat: 2, text: PALS.布丁!.win[0], glad: true })
  })
  it('我赢了，由一位牌友服输；平局、安静档、复盘、越少越好的游戏都不说', async () => {
    await open()
    session.result = { winners: [0] }; await settle()
    expect(said.value).toMatchObject({ glad: false })
    app!.unmount(); await open()
    session.result = { winners: [0, 1, 2] }; await settle()
    expect(said.value).toBeNull()
    app!.unmount(); await open(); setLively('quiet')
    session.result = { winners: [1] }; await settle()
    expect(said.value).toBeNull()
    setLively('normal'); app!.unmount(); await open('nimmt')
    await score(5, 0, 0); await score(5, 9, 0)
    expect(said.value).toBeNull()
  })
})

describe('不抢在终局演出前面说谁赢了', () => {
  it.each([['演出长的等揭晓', 6800, false], ['平常的当场就变脸', 900, true]])('%s', async (_, outro, at0) => {
    vi.useFakeTimers()
    // 电脑宽度：右侧常驻玩家列表
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('1080px'), addEventListener() {}, removeEventListener() {} }))
    const { gameById } = await import('../../src/games/catalog'), { default: GameTable } = await import('../../src/components/games/GameTable.vue')
    const players = ['我', '小麦', '阿橘'].map((name, seat) => ({ seat, id: `l${seat}`, name, kind: seat ? 'ai' : 'human', avatar: null, connected: true, autopilot: false }))
    const session = shallowReactive({ mode: 'local', state: { a: 1 }, epoch: 0, thinking: null, active: [] as number[], isMyTurn: false, busy: false, mySeat: 0, result: null as unknown, onEvents: () => () => {}, players })
    app = createApp({ render: () => h(GameTable as never, { meta: gameById('avalon'), module: { engine: {}, outro }, view: defineComponent(() => () => h('div')), session, conn: null }) })
    app.use(createPinia()).mount(document.body.appendChild(document.createElement('div')))
    await settle()
    const face = () => document.querySelectorAll('.strip li')[1]!.querySelector('.pal')!.innerHTML, before = face()
    session.result = { winners: [1], reason: '' }; await settle()
    expect([face() !== before, !!document.querySelector('.quip')]).toEqual([at0, at0])
    await vi.advanceTimersByTimeAsync(outro - 100); await settle()
    expect(face()).not.toBe(before)
    expect(document.querySelector('.quip')).not.toBeNull()
  })
})
