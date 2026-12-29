// @vitest-environment jsdom
/** 联机桌边的小动作：别人发来的都要核对、谁的动作多快算刷屏、两个人举杯才碰、哪儿算空着的桌面、纸飞机不倒着飞。 */
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, shallowReactive, shallowRef, type App, type Component } from 'vue'
import type { RoomConnection } from '../../src/games/core/connection'
import { SocialRoom } from '../../src/games/social/social'
import { CHANNEL, flightPath, PLANE_LINES, TableActs, type TableAct } from '../../src/games/social/tableActs'
import { cheeredAt } from '../../src/utils/cheers'

const m = vi.hoisted(() => ({ calm: false, play: vi.fn() }))
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: m.play, playAt: (_: number, ...a: unknown[]) => m.play(...a), vibrate: () => {} }))
vi.mock('canvas-confetti', () => ({ default: () => {} }))
vi.stubGlobal('matchMedia', (q: string) => ({ matches: m.calm && q.includes('reduced-motion'), addEventListener() {}, removeEventListener() {} }))

const T0 = new Date('2026-12-24T21:05:00').getTime()
/** 一张桌子，几条连接：relay 只发给别人，和服务端一样 */
function table(names: string[], { ai = 0, status = 'finished', watchers = [] as string[] } = {}) {
  const seats = [...names.map((name, i) => ({ seat: i, id: `u:${i}`, kind: 'human', name, avatar: null, connected: true })), ...Array.from({ length: ai }, (_, i) => ({ seat: names.length + i, id: `ai:${names.length + i}`, kind: 'ai', name: '小麦', avatar: null, connected: true }))]
  const info = { code: 'ABCDEF', kind: 'gomoku', status, round: 1, host: 'u:0', options: {}, seats, spectators: watchers.map((name, i) => ({ id: `g:${i}`, name, avatar: null })) }
  const people = [...seats.filter((s) => s.kind === 'human'), ...info.spectators]
  const conns = people.map((p) => {
    const handlers = new Map<string, Set<(m: any) => void>>()
    const conn = {
      code: 'ABCDEF', online: true, sent: [] as any[], chat: [], status: { phase: 'open' }, isHost: p.id === 'u:0', room: { you: p.id, info },
      now: () => T0,
      on(t: string, fn: (m: any) => void) { if (!handlers.has(t)) handlers.set(t, new Set()); handlers.get(t)!.add(fn); return () => { handlers.get(t)!.delete(fn) } },
      onRelay(ch: string, fn: (d: unknown, from: string, name: string) => void) { return conn.on('relay', (r) => { if (r.ch === ch) fn(r.data, r.from, r.name) }) },
      relay(ch: string, data: unknown, to?: string) {
        if (!conn.online) return false
        conn.sent.push({ data, to })
        for (const other of conns) if (other !== conn && other.online && (!to || other.room.you === to)) other.fire('relay', { ch, data: JSON.parse(JSON.stringify(data)), from: p.id, name: p.name })
        return true
      },
      send: () => true,
      fire(t: string, message: unknown = {}) { for (const fn of [...(handlers.get(t) ?? [])]) fn(message) },
      listeners: () => [...handlers.values()].reduce((n, s) => n + s.size, 0),
    }
    return conn
  })
  const all = (t: string, message: unknown = {}) => conns.forEach((c) => c.fire(t, message))
  return { info, conns, all }
}
const sit = (conn: ReturnType<typeof table>['conns'][number], muted = new Set<string>()) => {
  const acts = new TableActs(conn as unknown as RoomConnection, muted), seen: TableAct[] = []
  acts.onAct((a) => seen.push(a))
  return { acts, seen }
}

let app: App | null = null
/** jsdom 没有动画：到时间就算放完 */
Element.prototype.animate = function (_: unknown, o: KeyframeAnimationOptions) { return { finished: new Promise<void>((r) => setTimeout(r, Number(o.duration))), cancel() {} } } as never
beforeEach(() => { vi.useFakeTimers({ now: T0 }); vi.advanceTimersByTime(10); localStorage.clear(); m.calm = false; m.play.mockClear() })
afterEach(() => { app?.unmount(); app = null; vi.useRealTimers(); document.body.replaceChildren(); document.head.querySelectorAll('style').forEach((s) => s.remove()) })

describe('别人发来的动作', () => {
  it('坐标收进屏幕里；不是数字、不认识的动作、空的都不理', () => {
    const t = table(['甲', '乙']), { seen } = sit(t.conns[0]!)
    const send = (data: unknown) => t.conns[0]!.fire('relay', { ch: CHANNEL, data, from: 'u:1', name: '乙' })
    for (const bad of [null, 'knock', {}, { k: 'knock' }, { k: 'knock', x: '1', y: 0 }, { k: 'knock', x: NaN, y: 0 }, { k: 'boom', x: 1, y: 1 }]) send(bad)
    expect(seen).toEqual([])
    send({ k: 'knock', x: 9, y: -3 })
    expect(seen).toMatchObject([{ kind: 'knock', name: '乙', x: 1, y: 0 }])
    // 别的频道是铃声、笔迹，不归这里管
    t.conns[0]!.fire('relay', { ch: 'bell', data: { k: 'knock', x: 0, y: 0 }, from: 'u:9', name: '丙' })
    expect(seen).toHaveLength(1)
  })
  it('传话只认预设的编号：夹带的文字不会显示出来；收信人不在房间里也不飞', () => {
    const t = table(['甲', '乙'], { ai: 1 }), { seen } = sit(t.conns[0]!)
    const send = (data: object) => { t.conns[0]!.fire('relay', { ch: CHANNEL, data: { k: 'plane', ...data }, from: 'u:1', name: '乙' }); vi.advanceTimersByTime(2100) }
    send({ to: 'u:0', line: '随便写一句骂人的' })
    send({ to: 'u:0', line: 'toString' })
    send({ to: 'u:404', line: 'nice' })
    send({ to: 'u:1', line: 'nice' })
    expect(seen).toEqual([])
    send({ to: 'u:0', line: 'nice', text: '夹带的话' })
    send({ to: 'ai:2', line: 'again' })
    expect(seen).toMatchObject([{ kind: 'plane', from: 'u:1', to: 'u:0', text: PLANE_LINES[0].text }, { to: 'ai:2', text: '再来一局！' }])
  })
  it('同一个人两秒只算一次，换个人、换种动作不受影响；屏蔽的人完全看不见', () => {
    const muted = new Set<string>(), t = table(['甲', '乙', '丙']), { seen } = sit(t.conns[0]!, muted)
    const knock = (n: number) => t.conns[0]!.fire('relay', { ch: CHANNEL, data: { k: 'knock', x: 0.5, y: 0.5 }, from: `u:${n}`, name: `P${n}` })
    knock(1); knock(1); knock(2)
    t.conns[0]!.fire('relay', { ch: CHANNEL, data: { k: 'plane', to: 'u:0', line: 'nice' }, from: 'u:1', name: 'P1' })
    expect(seen.map((a) => a.kind)).toEqual(['knock', 'knock', 'plane'])
    vi.advanceTimersByTime(2100)
    muted.add('u:1')
    knock(1); knock(2)
    expect(seen.map((a) => a.name ?? '')).toEqual(['P1', 'P2', 'P1', 'P2'])
  })
  it('对方守着两秒的规矩发，网络抖一下提前到了也照样演；挤得太近的才算刷屏', () => {
    const t = table(['甲', '乙']), { seen } = sit(t.conns[0]!), knock = () => t.conns[0]!.fire('relay', { ch: CHANNEL, data: { k: 'knock', x: 0.5, y: 0.5 }, from: 'u:1', name: '乙' })
    for (let i = 0; i < 5; i++) { knock(); vi.advanceTimersByTime(1800) }
    expect(seen).toHaveLength(5)
    for (let i = 0; i < 5; i++) { knock(); vi.advanceTimersByTime(200) }
    expect(seen).toHaveLength(6)
  })
  it('自己连着敲只往外传一次；纸飞机要等两秒再折，没传出去的那架不算', () => {
    const t = table(['甲', '乙']), { acts, seen } = sit(t.conns[0]!), far = sit(t.conns[1]!)
    acts.knock(0.2, 0.3); acts.knock(0.2, 0.3)
    expect([far.seen.length, seen.length]).toEqual([1, 0]) // 自己那一下桌子已经响过，不再演第二遍
    t.conns[0]!.online = false
    expect(acts.plane('u:1', 'nice')).toBe(false)
    expect(acts.state.resting).toBe(false)
    t.conns[0]!.online = true
    expect([acts.plane('u:1', 'nice'), acts.plane('u:1', 'nice')]).toEqual([true, false])
    expect([seen.length, far.seen.length]).toEqual([1, 2])
    vi.advanceTimersByTime(2100)
    expect(acts.plane('u:1', 'nice')).toBe(true)
  })
})

describe('散场前碰杯', () => {
  const over = (t: ReturnType<typeof table>) => t.all('state', { result: { winners: [0] } })
  const clinks = (seen: TableAct[]) => seen.flatMap((a) => (a.kind === 'clink' ? [a.names] : []))
  const stamped = () => cheeredAt('gomoku', new Date(T0 + 1000).toISOString())

  it('先举的人等着，第二个人举了才碰：两边各演一次，票根上记一笔', () => {
    const t = table(['甲', '乙']), a = sit(t.conns[0]!), b = sit(t.conns[1]!)
    over(t)
    expect(a.acts.cheer()).toBe(true)
    expect([clinks(a.seen), clinks(b.seen), a.acts.state.raised, a.acts.state.toasted, b.acts.state.calling]).toEqual([[], [], true, false, '甲'])
    expect(stamped()).toBe(false)
    b.acts.cheer()
    expect([clinks(a.seen), clinks(b.seen)]).toEqual([[['你', '乙']], [['你', '甲']]])
    expect([a.acts.state.toasted, b.acts.state.toasted, stamped()]).toEqual([true, true, true])
    // 再点没有用，不会一直碰
    a.acts.cheer(); b.acts.cheer()
    expect([clinks(a.seen).length, clinks(b.seen).length]).toEqual([1, 1])
  })
  it('收局五分钟后刷新回来才碰：用的还是收局那一刻，票根对得上；换了一局不会认错', () => {
    sessionStorage.clear()
    const t = table(['甲', '乙']), first = sit(t.conns[0]!)
    over(t)
    first.acts.dispose()
    t.conns.forEach((c) => { c.now = () => T0 + 300_000 })
    const back = sit(t.conns[0]!), mate = sit(t.conns[1]!)
    t.all('welcome', { result: { winners: [0] } })
    mate.acts.cheer(); back.acts.cheer()
    expect(stamped()).toBe(true)
    localStorage.clear()
    t.info.round = 2
    t.all('room'); t.all('state', { result: { winners: [0] } })
    mate.acts.cheer(); back.acts.cheer()
    expect([stamped(), cheeredAt('gomoku', new Date(T0 + 300_000).toISOString())]).toEqual([false, true])
  })
  it('我没举杯：看得见他们碰，我的票根不盖戳', () => {
    const t = table(['甲', '乙', '丙']), a = sit(t.conns[0]!), b = sit(t.conns[1]!)
    over(t)
    // 三个人共用一份本机存储，只看丙：先让另外两个不写
    const keep = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {})
    const c = sit(t.conns[2]!)
    a.acts.cheer(); b.acts.cheer()
    expect(keep).toHaveBeenCalledTimes(2)
    expect(clinks(c.seen)).toEqual([['甲', '乙']])
    expect(c.acts.state).toMatchObject({ raised: false, toasted: false, calling: '乙' })
    c.acts.cheer()
    expect(keep).toHaveBeenCalledTimes(3)
    expect(clinks(c.seen).at(-1)![0]).toBe('你')
    keep.mockRestore()
  })
  it('桌上只有 AI、或者对面已经掉线：直接碰；等着的时候人走了也不用一直等', () => {
    const solo = table(['甲'], { ai: 2, watchers: ['看客'] }), a = sit(solo.conns[0]!)
    over(solo)
    a.acts.cheer()
    expect(clinks(a.seen)).toEqual([['你', '方糖']])
    const t = table(['甲', '乙']), b = sit(t.conns[0]!)
    over(t)
    b.acts.cheer()
    expect(clinks(b.seen)).toEqual([])
    t.info.seats[1]!.connected = false
    t.all('room'); t.all('room')
    expect(clinks(b.seen)).toEqual([['你', '方糖']])
  })
  it('没打完、上一局晚到、旁观的人举杯都不算；换一局杯子收走，可以重新举', () => {
    const t = table(['甲', '乙'], { status: 'playing', watchers: ['看客'] }), a = sit(t.conns[0]!)
    const from = (who: string, round: number) => { t.conns[0]!.fire('relay', { ch: CHANNEL, data: { k: 'cheer', round }, from: who, name: who }) }
    from('u:1', 1)
    expect(a.acts.state.calling).toBe('')
    over(t)
    from('u:1', 0); from('g:0', 1)
    expect(a.acts.state.calling).toBe('')
    from('u:1', 1)
    expect(a.acts.state.calling).toBe('乙')
    a.acts.cheer()
    expect(a.acts.state.toasted).toBe(true)
    Object.assign(t.info, { round: 2, status: 'playing' })
    t.all('room')
    expect(a.acts.state).toMatchObject({ raised: false, toasted: false, calling: '' })
    over(t)
    a.acts.cheer()
    expect(a.acts.state).toMatchObject({ raised: true, toasted: false })
  })
  it('断线时举不起来，连上可以再点；刚重连、漏听了我那一下的人也碰得上', () => {
    const t = table(['甲', '乙']), a = sit(t.conns[0]!)
    over(t)
    t.conns[0]!.online = false
    expect(a.acts.cheer()).toBe(false)
    expect(a.acts.state.raised).toBe(false)
    t.conns[0]!.online = true
    a.acts.cheer()
    const late = sit(t.conns[1]!) // 这时才连上，没听见甲举杯
    t.conns[1]!.fire('welcome', { result: { winners: [0] } })
    late.acts.cheer()
    expect([clinks(late.seen), clinks(a.seen)]).toEqual([[['你', '甲']], [['你', '乙']]])
    // 回声只回一次，不会来回弹
    expect([t.conns[0]!.sent.length, t.conns[1]!.sent.length]).toEqual([2, 1])
  })
  it('离开房间后监听全部撤掉', () => {
    const t = table(['甲', '乙']), { acts } = sit(t.conns[0]!)
    const idle = vi.getTimerCount()
    acts.plane('u:1', 'nice')
    expect(vi.getTimerCount()).toBe(idle + 1)
    acts.dispose()
    expect([t.conns[0]!.listeners(), vi.getTimerCount()]).toEqual([0, idle])
  })
})

describe('纸飞机怎么飞', () => {
  const bounds = { w: 390, h: 800 }
  it.each([['往右上', { x: 40, y: 700 }, { x: 350, y: 80 }], ['往左', { x: 360, y: 300 }, { x: 30, y: 320 }], ['直着往上', { x: 60, y: 700 }, { x: 60, y: 90 }], ['贴着顶', { x: 20, y: 20 }, { x: 370, y: 20 }]])('%s：两头对得上，不飞出屏幕，机头不会突然倒转', (_, a, b) => {
    const { frames, duration } = flightPath(a, b, bounds), first = frames[0]!, end = frames.at(-1)!
    expect([first.x, first.y].map(Math.round)).toEqual([a.x, a.y])
    expect([end.x, end.y].map(Math.round)).toEqual([b.x, b.y])
    for (const f of frames) { expect(f.x).toBeGreaterThan(0); expect(f.x).toBeLessThan(bounds.w); expect(f.y).toBeGreaterThan(0); expect(f.y).toBeLessThan(bounds.h) }
    for (let i = 1; i < frames.length; i++) expect(Math.abs(frames[i]!.turn - frames[i - 1]!.turn)).toBeLessThan(60)
    expect(duration).toBeLessThanOrEqual(1300)
  })
  it('往左飞时上下翻过来，不会肚皮朝天', () => {
    expect([flightPath({ x: 300, y: 200 }, { x: 20, y: 200 }, bounds).mirror, flightPath({ x: 20, y: 200 }, { x: 300, y: 200 }, bounds).mirror]).toEqual([-1, 1])
  })
})

describe('敲桌子', () => {
  async function desk(html: string) {
    const root = document.body.appendChild(document.createElement('div'))
    root.id = 'app'
    root.innerHTML = html
    const { default: DeskKnock } = await import('../../src/components/desk/DeskKnock.vue')
    app = createApp(DeskKnock)
    app.mount(document.createElement('div'))
    const { knockRelay } = await import('../../src/components/desk/deskLife'), relay = vi.fn()
    knockRelay.value = relay
    const event = (type: string, el: Element, x: number, y: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, isPrimary: true }))
    const tap = (selector: string, x = 100, y = 100, to = x) => { const el = document.querySelector(selector)!; event('pointerdown', el, x, y); vi.advanceTimersByTime(40); event('pointerup', el, to, y) }
    return { relay, tap, knocks: () => m.play.mock.calls.filter(([n]) => n === 'knock').length }
  }
  it('空桌面连点两下才响，传出去的是占屏幕的比例；隔太久、差太远、拖着走都不算', async () => {
    const t = await desk('<main><div class="bare"></div></main>')
    t.tap('.bare'); vi.advanceTimersByTime(400); t.tap('.bare')
    vi.advanceTimersByTime(400)
    t.tap('.bare', 10); vi.advanceTimersByTime(60); t.tap('.bare', 200)
    vi.advanceTimersByTime(400)
    t.tap('.bare', 10, 10, 60); vi.advanceTimersByTime(60); t.tap('.bare', 10, 10)
    expect(t.knocks()).toBe(0)
    vi.advanceTimersByTime(400)
    t.tap('.bare', 256, 384); vi.advanceTimersByTime(60); t.tap('.bare', 256, 384)
    expect(t.knocks()).toBe(1)
    expect(t.relay.mock.calls).toEqual([[256 / innerWidth, 384 / innerHeight]])
    expect(JSON.parse(localStorage.getItem('fz_under_desk')!).knocks).toBe(1)
    // 第三下是新的开始，不会一路笃笃下去
    vi.advanceTimersByTime(60); t.tap('.bare', 256, 384)
    expect(t.knocks()).toBe(1)
  })
  it.each([['按钮', '<button class="x"></button>'], ['画布', '<canvas class="x"></canvas>'], ['按钮里的图标', '<button><i class="x"></i></button>'], ['会变手形的格子', '<div class="x" style="cursor: pointer"></div>'], ['自己管手势的手柄', '<div style="touch-action: none"><div class="x"></div></div>'], ['首页的卡片', '<section class="card"><div class="x"></div></section>'], ['一段字', '<p class="x">字</p>']])('%s不是桌面', async (_, html) => {
    const t = await desk(html)
    t.tap('.x'); vi.advanceTimersByTime(60); t.tap('.x')
    expect([t.knocks(), t.relay.mock.calls.length]).toEqual([0, 0])
  })
  it('等待室里卡片空白处能敲；弹窗不在桌面上；减弱动效时只留字和声音', async () => {
    m.calm = true
    const t = await desk('<div class="lobby"><section class="card"><div class="x"></div></section></div>')
    document.body.insertAdjacentHTML('beforeend', '<div class="overlay"></div>')
    t.tap('.overlay'); vi.advanceTimersByTime(60); t.tap('.overlay')
    expect(t.knocks()).toBe(0)
    vi.advanceTimersByTime(400)
    const before = document.body.children.length
    t.tap('.x'); vi.advanceTimersByTime(60); t.tap('.x')
    expect(t.knocks()).toBe(1)
    expect([...document.body.children].slice(before).map((e) => e.className)).toEqual(['comic-pop'])
  })
})

describe('接到界面上', () => {
  async function mount(component: Component, props: Record<string, unknown>, provide?: (app: App) => void) {
    app = createApp({ render: () => h(component, props) })
    provide?.(app)
    app.use(createPinia()).mount(document.body.appendChild(document.createElement('div')))
    await nextTick()
  }
  const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.includes(text))

  it('悬浮坞：给了 acts 才有纸飞机；选好人点一句就飞，歇着的时候点不动', async () => {
    const t = table(['甲', '乙', '丙']), conn = t.conns[0]! as unknown as RoomConnection, social = new SocialRoom(conn), acts = new TableActs(conn), plane = vi.spyOn(acts, 'plane')
    const Dock = (await import('../../src/games/social/RoomSocialDock.vue')).default
    social.state.open = true
    await mount(Dock, { social })
    expect(button('纸飞机')).toBeUndefined()
    app!.unmount()
    await mount(Dock, { social, acts })
    button('纸飞机')!.click(); await nextTick()
    // 三个人的桌子要先挑一个
    button('再来一局！')!.click()
    expect(plane).not.toHaveBeenCalled()
    button('丙')!.click(); await nextTick()
    button('再来一局！')!.click(); await nextTick()
    button('再来一局！')!.click()
    expect(plane.mock.calls).toEqual([['u:2', 'again']])
    expect(document.body.textContent).toContain('歇一下再来')
    // 别的标签页不跟着歇
    button('表情')!.click(); await nextTick()
    expect(document.body.textContent).not.toContain('歇一下再来')
  })
  it('减弱动效：纸条直接出现在收信人那儿，三秒后收走；卸载后定时器清干净', async () => {
    m.calm = true
    const t = table(['甲', '乙']), acts = new TableActs(t.conns[0]! as unknown as RoomConnection)
    await mount((await import('../../src/components/games/RoomMicroActs.vue')).default, { acts })
    acts.plane('u:1', 'lucky'); await nextTick()
    expect(document.querySelector('.plane')).toBeNull()
    expect(document.querySelector('.slip')!.textContent).toBe('你借我点手气')
    vi.advanceTimersByTime(3100); await nextTick()
    vi.advanceTimersByTime(1000); await nextTick()
    expect(document.querySelector('.slip')).toBeNull()
    vi.advanceTimersByTime(2000)
    acts.plane('u:1', 'lucky')
    app!.unmount(); app = null
    acts.dispose()
    expect(vi.getTimerCount()).toBe(0)
  })
  it('有动效：先飞，落地才摊开；飞在半路就离开也不留东西', async () => {
    const t = table(['甲', '乙']), acts = new TableActs(t.conns[0]! as unknown as RoomConnection)
    await mount((await import('../../src/components/games/RoomMicroActs.vue')).default, { acts })
    acts.plane('u:1', 'nice'); await nextTick()
    expect([document.querySelectorAll('.plane').length, document.querySelectorAll('.slip').length]).toEqual([1, 0])
    await vi.advanceTimersByTimeAsync(1400); await nextTick()
    expect([document.querySelectorAll('.plane').length, document.querySelectorAll('.slip').length]).toEqual([0, 1])
    await vi.advanceTimersByTimeAsync(1000)
    acts.plane('u:1', 'nice'); await nextTick()
    m.play.mockClear()
    app!.unmount(); app = null
    await vi.advanceTimersByTimeAsync(5000)
    expect([m.play.mock.calls.length, document.querySelector('.micro-acts')]).toEqual([0, null])
    acts.dispose()
  })
  it('房主管理别人：方块没有代打，不列「让 AI 接管」，踢人写明不计胜负；别的桌照旧', async () => {
    vi.resetModules()
    vi.useRealTimers()
    const GameTable = (await import('../../src/components/games/GameTable.vue')).default, { SOCIAL: key, SocialRoom: Room } = await import('../../src/games/social/social'), { gameById } = await import('../../src/games/catalog')
    const labels = async (kind: string, realtime?: object) => {
      const t = table(['甲', '乙']), conn = t.conns[0]!, social = new Room(conn as unknown as RoomConnection)
      const session = shallowReactive({ mode: 'online', state: {}, players: t.info.seats, result: null as unknown, mySeat: 0, active: [0], isMyTurn: true, busy: false, thinking: null, epoch: 0, canUndo: false, onEvents: () => () => {} })
      await mount(GameTable as never, { meta: gameById(kind as never), module: { engine: {}, outro: 0, ...(realtime ? { realtime } : {}) }, view: defineComponent(() => () => h('div')), session, conn }, (a) => { a.provide(key, shallowRef(social)) })
      social.state.managing = t.info.seats[1]!.id; await nextTick(); await nextTick()
      await vi.waitFor(() => { if (!document.querySelector('.manage')) throw new Error('菜单没打开') }, { timeout: 4000 })
      const list = [...document.querySelectorAll('.manage button')].map((b) => b.textContent!.trim())
      social.dispose(); app!.unmount(); app = null; document.body.replaceChildren()
      return list
    }
    expect(await labels('gomoku')).toEqual(expect.arrayContaining(['让 AI 暂时接管', '移出房间，座位换成 AI']))
    const duel = await labels('tetris', { leave: '' })
    expect(duel).toContain('移出房间，本局不计胜负')
    expect(duel.join()).not.toContain('AI')
  })
  async function finish(over: { winners: number[]; mySeat: number | null }) {
    const t = table(['甲', '乙']), conn = t.conns[0]!, acts = new TableActs(conn as unknown as RoomConnection), stamp = { props: ['refId', 'on'], render(this: { refId: string; on: string }) { return h('i', { class: 'stamp-pad' }, `${this.refId} ${this.on}`) } }
    vi.doMock('../../src/components/desk/CinnabarStamp.vue', () => ({ __esModule: true, default: stamp }))
    vi.resetModules()
    vi.useRealTimers()
    const GameTable = (await import('../../src/components/games/GameTable.vue')).default, { ACTS: key } = await import('../../src/games/social/tableActs'), { gameById } = await import('../../src/games/catalog')
    const session = shallowReactive({ mode: 'online', state: {}, players: t.info.seats, result: null as unknown, mySeat: over.mySeat, active: [0], isMyTurn: false, busy: false, thinking: null, epoch: 0, canUndo: false, onEvents: () => () => {} })
    await mount(GameTable as never, { meta: gameById('gomoku'), module: { engine: {}, outro: 0 }, view: defineComponent(() => () => h('div')), session, conn }, (a) => { a.provide(key, shallowRef(acts)) })
    session.result = { winners: over.winners }
    t.all('state', { result: session.result })
    await vi.waitFor(() => { if (!button('拍立得')) throw new Error('结算还没弹出来') }, { timeout: 4000 })
    return { t, acts }
  }
  it('结算里：赢家多一块盖章的纸，写着房间和第几局；举杯后按钮改成等人，对面碰上就写已碰杯', async () => {
    const { t, acts } = await finish({ winners: [0], mySeat: 0 })
    await vi.waitFor(() => { if (!document.querySelector('.stamp-pad')) throw new Error('没有盖章的地方') }, { timeout: 4000 })
    expect(document.querySelector('.stamp-pad')!.textContent).toBe('ABCDEF:1 五子棋')
    expect(JSON.parse(localStorage.getItem('fz_under_desk')!).latest).toEqual(expect.any(Number))
    button('碰')!.click(); await nextTick()
    expect(button('碰')!.textContent).toContain('等人来碰')
    expect(button('碰')!.disabled).toBe(true)
    t.conns[0]!.fire('relay', { ch: CHANNEL, data: { k: 'cheer', round: 1 }, from: 'u:1', name: '乙' }); await nextTick()
    expect(button('碰')!.textContent).toContain('已碰杯')
    acts.dispose()
  })
  it('打平时引擎把全桌都算赢家：不让盖「旗开得胜」，碰杯照旧', async () => {
    const tie = await finish({ winners: [0, 1], mySeat: 0 })
    await new Promise((r) => setTimeout(r, 30))
    expect([!!document.querySelector('.stamp-pad'), !!button('碰')]).toEqual([false, true])
    tie.acts.dispose()
  })
  it('输了没有盖章；观战的人没有碰杯', async () => {
    const lost = await finish({ winners: [1], mySeat: 0 })
    await new Promise((r) => setTimeout(r, 30))
    expect([!!document.querySelector('.stamp-pad'), !!button('碰')]).toEqual([false, true])
    lost.acts.dispose(); app!.unmount(); document.body.replaceChildren()
    const watch = await finish({ winners: [1], mySeat: null })
    expect(button('碰')).toBeUndefined()
    watch.acts.dispose()
  })
})
