// @vitest-environment jsdom
/** 房间互动：频控与服务端一致、锚点选取、弹道、配置表。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref, withDirectives } from 'vue'
import { anchorOf, vAnchor } from '../../src/games/social/anchor'
import { EMOTES, emoteByGlyph } from '../../src/games/social/emotes'
import { PACKS, phraseText } from '../../src/games/social/phrases'
import { PROPS } from '../../src/games/social/props'
import { SocialRoom, type Interaction } from '../../src/games/social/social'
import { arcPoint, flightTime, Stage } from '../../src/games/social/stage'
import type { RoomConnection } from '../../src/games/core/connection'

function fakeConn() {
  const handlers = new Map<string, (m: unknown) => void>()
  const sent: unknown[] = []
  const conn = {
    online: true, isHost: true,
    room: { you: 'u:1', info: { status: 'playing', seats: [{ seat: 0, kind: 'human', id: 'u:1', name: '我', avatar: null }, { seat: 1, kind: 'ai', id: 'ai:1', name: '小麦', avatar: null }, { seat: 2, kind: 'empty', id: 'ai:2', name: '', avatar: null }], spectators: [{ id: 'g:9', name: '看客', avatar: null }, { id: 'u:1', name: '我', avatar: null }] } },
    on: (t: string, fn: (m: unknown) => void) => { handlers.set(t, fn); return () => handlers.delete(t) },
    send(m: unknown) { if (!this.online) return false; sent.push(m); return true },
  }
  return { conn, sent, handlers, room: new SocialRoom(conn as unknown as RoomConnection) }
}

describe('互动频控', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })
  it('连点两下后要歇 1.2 秒，按钮状态同步', () => {
    const { room, sent } = fakeConn()
    vi.advanceTimersByTime(10)
    expect([room.send('prop', 'tomato', 'ai:1'), room.send('prop', 'tomato', 'ai:1'), room.send('prop', 'tomato', 'ai:1')]).toEqual([true, true, false])
    expect(sent).toHaveLength(2)
    expect(room.state.resting).toBe(true)
    vi.advanceTimersByTime(1250)
    expect(room.state.resting).toBe(false)
    expect(room.send('prop', 'egg', 'ai:1')).toBe(true)
  })
  it('同一句话术 2.5 秒内不重复，换一句可以', () => {
    const { room, sent } = fakeConn()
    vi.advanceTimersByTime(10)
    expect(room.send('phrase', 'hurry', null, 'sichuan')).toBe(true)
    vi.advanceTimersByTime(1300)
    expect(room.send('phrase', 'hurry', null, 'sichuan')).toBe(false)
    expect(room.send('phrase', 'nice', null, 'sichuan')).toBe(true)
    expect(sent.at(-1)).toEqual({ t: 'interact', kind: 'phrase', id: 'nice', pack: 'sichuan' })
  })
  it('断线时没发出去，不消耗次数', () => {
    const { room, conn } = fakeConn()
    vi.advanceTimersByTime(10)
    conn.online = false
    expect(room.send('emote', 'like')).toBe(false)
    conn.online = true
    expect([room.send('emote', 'like'), room.send('emote', 'like')]).toEqual([true, true])
  })
})

describe('互动总线', () => {
  it('列出除自己以外的人，空位不算', () => expect(fakeConn().room.people.map((p) => [p.id, p.watching])).toEqual([['ai:1', false], ['g:9', true]]))
  it('屏蔽后收不到他的道具和表情，恢复后又能收到；释放后不再转发', () => {
    const { room, handlers } = fakeConn(), got: Interaction[] = []
    room.onEvent((e) => got.push(e))
    const event = { key: 'a', kind: 'prop', id: 'egg', from: 'g:9', name: '看客', to: 'u:1', combo: 1, pack: '' }
    const chat = { entry: { id: 'c1', from: 'g:9', name: '看客', text: '👍', emote: true } }
    room.toggleMute('g:9')
    handlers.get('interact')!(event); handlers.get('chat')!(chat)
    expect(got).toHaveLength(0)
    room.toggleMute('g:9')
    handlers.get('interact')!(event); handlers.get('chat')!(chat)
    handlers.get('chat')!({ entry: { ...chat.entry, id: 'c2', text: '普通聊天', emote: false } })
    expect(got.map((e) => [e.kind, e.id])).toEqual([['prop', 'egg'], ['emote', '👍']])
    room.dispose()
    expect(handlers.size).toBe(0)
  })
})

describe('方言话术', () => {
  it('收到后按对方的方言记一条文字到聊天；屏蔽的人、认不出的话术不记', () => {
    const { conn, room, handlers } = fakeConn(), chat: Array<{ from: string; text: string }> = []
    Object.assign(conn, { chat, now: () => 5 })
    const say = (over: object) => handlers.get('interact')!({ key: 'k', kind: 'phrase', id: 'hurry', from: 'g:9', name: '看客', to: null, combo: 1, pack: 'sichuan', ...over })
    say({})
    expect(chat).toMatchObject([{ from: 'g:9', text: phraseText('sichuan', 'hurry'), emote: false }])
    say({ id: 'nope' }); say({ pack: 'klingon' }); say({ kind: 'prop', id: 'tomato', to: 'u:1' })
    room.toggleMute('g:9')
    say({})
    expect(chat).toHaveLength(1)
  })
  it('断线重连整表换掉聊天后，话术按时间补回原位；房主清空后不再补', () => {
    const { conn, handlers } = fakeConn()
    let clock = 100
    const chat: Array<{ id: string; at: number }> = []
    Object.assign(conn, { chat, now: () => clock })
    const say = (key: string) => handlers.get('interact')!({ key, kind: 'phrase', id: 'hurry', from: 'g:9', name: '看客', to: null, combo: 1, pack: 'sichuan' })
    say('a'); clock = 300; say('b')
    chat.splice(0, chat.length, { id: 'server-1', at: 50 }, { id: 'server-2', at: 200 })
    handlers.get('welcome')!({})
    expect(chat.map((m) => m.id)).toEqual(['server-1', 'a', 'server-2', 'b'])
    chat.splice(0)
    handlers.get('chatcleared')!({})
    handlers.get('welcome')!({})
    expect(chat).toEqual([])
  })
  it('屏蔽时通知语音一起不听，恢复时放开', () => {
    const { room } = fakeConn(), calls: unknown[] = []
    room.onMute = (id, on) => calls.push([id, on])
    room.toggleMute('g:9'); room.toggleMute('g:9')
    expect(calls).toEqual([['g:9', true], ['g:9', false]])
  })
  it('只有番茄连击会喊彩蛋，且五套方言都有这句', () => {
    expect(PROPS.filter((p) => p.cry).map((p) => p.id)).toEqual(['tomato'])
    for (const p of PACKS) expect(phraseText(p.id, 'combo')).not.toBe('')
  })
})

describe('头像锚点', () => {
  const box = (el: Element, left: number, top: number, width: number, height: number) => { el.getBoundingClientRect = () => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => '' }) }
  it('优先看得见的主头像；收起或滚出屏幕时退到整格；都看不见时没有；换人和卸载后登记跟着变', async () => {
    const id = ref('u:7'), root = document.createElement('div')
    const app = createApp({ render: () => h('div', [withDirectives(h('li'), [[vAnchor, id.value]]), withDirectives(h('i'), [[vAnchor, id.value, '', { main: true }]])]) })
    app.mount(root)
    const li = root.querySelector('li')!, face = root.querySelector('i')!
    box(li, 10, 10, 200, 50); box(face, 14, 14, 32, 32)
    expect(anchorOf('u:7')).toBe(face)
    box(face, 0, 0, 0, 0)
    expect(anchorOf('u:7')).toBe(li)
    box(li, 10, -40, 200, 50)
    expect(anchorOf('u:7')).toBeNull()
    box(li, 10, 10, 200, 50)
    id.value = 'u:8'
    await nextTick()
    expect([anchorOf('u:7'), anchorOf('u:8')]).toEqual([null, li])
    app.unmount()
    expect(anchorOf('u:8')).toBeNull()
  })
})

describe('弹道', () => {
  it('飞行时间随距离变化并封在 380–620 毫秒', () => {
    expect(flightTime({ x: 0, y: 0 }, { x: 10, y: 0 })).toBe(380)
    expect(flightTime({ x: 0, y: 0 }, { x: 500, y: 0 })).toBe(510)
    expect(flightTime({ x: 0, y: 0 }, { x: 3000, y: 0 })).toBe(620)
  })
  it('抛物线从起点到终点，中途比两端都高', () => {
    const a = { x: 100, y: 400 }, b = { x: 700, y: 300 }
    expect(arcPoint(a, b, 0)).toEqual(a)
    expect(arcPoint(a, b, 1)).toEqual(b)
    expect(arcPoint(a, b, 0.5).y).toBeLessThan(300)
  })
})

describe('舞台', () => {
  it('飞到后回调一次，落地加入的汁液接着画完，然后停帧', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    const calls: string[] = []
    const context = new Proxy({}, { get: (_, key) => () => { calls.push(String(key)); return { addColorStop: () => {} } }, set: () => true })
    const canvas = { width: 0, height: 0, getContext: () => context } as unknown as HTMLCanvasElement
    const stage = new Stage(canvas), hits: unknown[] = []
    stage.fly(PROPS[0]!, {} as HTMLImageElement, { x: 0, y: 300 }, () => ({ x: 200, y: 100 }), 60, (at) => { hits.push(at); stage.hit('splat', at, PROPS[0]!.colors, 60) })
    vi.advanceTimersByTime(300)
    expect(calls).toContain('drawImage')
    expect(hits).toHaveLength(0)
    vi.advanceTimersByTime(400)
    expect(hits).toEqual([{ x: 200, y: 100 }])
    calls.length = 0
    vi.advanceTimersByTime(200)
    expect(calls).toContain('quadraticCurveTo') // 汁液的轮廓
    vi.advanceTimersByTime(2500)
    expect(vi.getTimerCount()).toBe(0)
    vi.useRealTimers()
  })

  /** 假画布：记下调用，可以让某个方法报错 */
  function fake() {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    const calls: string[] = [], sets: string[] = [], broken = new Set<string>()
    const context = new Proxy({}, {
      get: (_, key) => () => { calls.push(String(key)); if (broken.has(String(key))) throw new TypeError(`${String(key)} is not a function`); return { addColorStop: () => {} } },
      set: (_, key) => { sets.push(String(key)); return true },
    })
    const canvas = { width: 0, height: 0, getContext: () => context } as unknown as HTMLCanvasElement
    return { calls, sets, broken, canvas, stage: new Stage(canvas), count: (name: string) => calls.filter((c) => c === name).length }
  }
  const at = { x: 100, y: 100 }, image = {} as HTMLImageElement
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

  it('一个动效画不出来：只跳过它，别的照常画，之后还能再演', () => {
    const { calls, broken, stage, count } = fake(), warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    broken.add('ellipse')
    stage.hit('splat', at, PROPS[0]!.colors, 60)
    vi.advanceTimersByTime(100)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(count('save')).toBe(count('restore'))
    expect(count('arc')).toBeGreaterThan(0) // 飞溅的汁点还在
    vi.advanceTimersByTime(3000)
    broken.clear(); calls.length = 0
    stage.hit('blast', at, PROPS[0]!.colors, 60)
    vi.advanceTimersByTime(100)
    expect(count('setTransform')).toBe(0) // 坐标在出错后的下一帧就恢复过了
    expect(count('stroke')).toBeGreaterThan(0)
  })
  it('旧版 iPhone 没有 roundRect 也画得出汁液；不用模糊阴影，渐变只建一次', () => {
    const { calls, sets, broken, stage, count } = fake(), warn = vi.spyOn(console, 'warn')
    broken.add('roundRect')
    stage.hit('splat', at, PROPS[0]!.colors, 60)
    vi.advanceTimersByTime(1000)
    expect(warn).not.toHaveBeenCalled()
    expect(calls).toContain('fill')
    expect(count('createRadialGradient')).toBe(1)
    expect(sets).not.toContain('shadowBlur')
  })
  it('飞行中不每帧量落点：起飞和落地各一次，滚动或窗口变化后再量；画布只在窗口变化时重设', () => {
    const { canvas, stage, count } = fake(), to = vi.fn(() => ({ x: 200, y: 100 })), hit = vi.fn()
    stage.fly(PROPS[0]!, image, { x: 0, y: 300 }, to, 60, hit)
    vi.advanceTimersByTime(200)
    expect(to).toHaveBeenCalledTimes(1)
    expect(count('setTransform')).toBe(1)
    const box = document.body.appendChild(document.createElement('div'))
    box.dispatchEvent(new Event('scroll')); vi.advanceTimersByTime(40) // 内部容器滚动
    expect(to).toHaveBeenCalledTimes(2)
    canvas.width = 0
    window.dispatchEvent(new Event('resize')); vi.advanceTimersByTime(40)
    expect(to).toHaveBeenCalledTimes(3)
    expect(canvas.width).toBeGreaterThan(0)
    expect(count('setTransform')).toBe(2)
    to.mockReturnValue({ x: 250, y: 90 })
    vi.advanceTimersByTime(700)
    expect(hit).toHaveBeenCalledWith({ x: 250, y: 90 }) // 没有滚动也以落地时的位置为准
    expect(to).toHaveBeenCalledTimes(4)
  })
  it('离开房间后不再监听窗口', () => {
    const on = vi.spyOn(window, 'addEventListener'), off = vi.spyOn(window, 'removeEventListener'), { stage } = fake()
    stage.dispose()
    // 函数和 capture 都要对得上，否则浏览器不会真的取消
    const pairs = (calls: unknown[][]) => calls.map(([name, fn, o]) => [name, fn, !!(o as AddEventListenerOptions | undefined)?.capture])
    expect(pairs(on.mock.calls)).toHaveLength(2)
    expect(pairs(off.mock.calls)).toEqual(pairs(on.mock.calls))
  })
  it('离开房间时舞台收尾：取消监听，只留自己的方言', async () => {
    const releasePacks = vi.spyOn(await import('../../src/design-system/voicePack'), 'releasePacks'), dispose = vi.spyOn(Stage.prototype, 'dispose')
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const { default: InteractionStage } = await import('../../src/games/social/InteractionStage.vue')
    const app = createApp(InteractionStage, { social: fakeConn().room })
    app.mount(document.createElement('div')); await nextTick(); await nextTick()
    app.unmount()
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(releasePacks).toHaveBeenCalledTimes(1)
  })
})

describe('素材与配置', () => {
  it('编号符合服务端格式且不重复，图片和动画都在', () => {
    for (const list of [PROPS, EMOTES]) {
      expect(new Set(list.map((x) => x.id)).size).toBe(list.length)
      expect(list.every((x) => /^[a-z0-9_-]{1,24}$/.test(x.id))).toBe(true)
    }
    expect(PROPS.every((p) => p.image)).toBe(true)
    expect(EMOTES.every((e) => e.url)).toBe(true)
  })
  it('聊天里现有的八个表情都有动画', () => expect(['👍', '😂', '😱', '🎉', '🤔', '😭', '❤️', '🔥'].filter((g) => !emoteByGlyph(g))).toEqual([]))
})
