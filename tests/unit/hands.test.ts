// @vitest-environment jsdom
/** 看得见对面的手：只发公共区域、节奏、换算、房规不进引擎。 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive, ref } from 'vue'
import GameOptions from '../../src/components/games/GameOptions.vue'
import type { RoomConnection } from '../../src/games/core/connection'
import { loadGame, type GameModule } from '../../src/games/core/registry'
import { LocalSession, OnlineSession, rebuild } from '../../src/games/core/session'
import type { PlayerInfo } from '../../src/games/core/types'
import { handsOn, hasHands, isOpenZone, rulesOnly } from '../../src/games/social/handZones'
import { HandSender, parseSpot, placeOf, spotAt, type Spot } from '../../src/games/social/hands'
import HandsLayer from '../../src/games/social/HandsLayer.vue'

/* eslint-disable @typescript-eslint/no-explicit-any */
/** jsdom 不排版：自己给每个元素定范围，并按范围做命中测试，后面的盖住前面的 */
const boxes = new Map<Element, [x: number, y: number, w: number, h: number]>()
function put(parent: Element, box: [number, number, number, number], attrs: Record<string, string> = {}) {
  const el = document.createElement('div')
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
  parent.append(el)
  boxes.set(el, box)
  el.getBoundingClientRect = () => ({ left: box[0], top: box[1], width: box[2], height: box[3], right: box[0] + box[2], bottom: box[1] + box[3], x: box[0], y: box[1], toJSON() {} })
  return el
}
let root: HTMLElement
beforeEach(() => {
  boxes.clear()
  document.body.innerHTML = ''
  root = put(document.body, [0, 0, 1000, 800])
  document.elementFromPoint = (x, y) => [...boxes].filter(([el, b]) => el.isConnected && x >= b[0] && y >= b[1] && x < b[0] + b[2] && y < b[1] + b[3]).at(-1)?.[0] ?? null
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

const point = (type: string, x: number, y: number, more: object = {}) => {
  const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, ...more }) as any
  Object.defineProperty(e, 'pointerType', { value: (more as any).pointerType ?? 'mouse' })
  return e
}

describe('哪些区域算公开', () => {
  it('只有点名的六款游戏，暗选的一款都没有', () => {
    for (const kind of ['splendor', 'azul', 'catan', 'gomoku', 'xiangqi', 'ticket']) expect(hasHands(kind)).toBe(true)
    for (const kind of ['nimmt', 'incan', 'avalon', 'forsale', 'loveletter', 'holdem', 'undercover', 'davinci', 'wingspan']) expect(hasHands(kind)).toBe(false)
    expect(isOpenZone('ticket', 'map')).toBe(true)
    expect(isOpenZone('ticket', '3')).toBe(false)
    expect(isOpenZone('gomoku', 'card-0-0')).toBe(false)
    expect(isOpenZone('splendor', 'card-0-0"] .hand [x="')).toBe(false)
  })
  it('界面里只有这六款打了标记，而且没有打在手牌一类的元素上', () => {
    const files: string[] = [], walk = (dir: string) => { for (const f of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, f.name); if (f.isDirectory()) walk(p); else if (p.endsWith('.vue')) files.push(p) } }
    walk('src')
    const marked = files.flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/<[^<>]*data-open-zone[^>]*/g)].map(([tag]) => ({ file, tag })))
    expect([...new Set(marked.map((m) => m.file.split('/').at(-2)))].sort()).toEqual(['azul', 'catan', 'gomoku', 'splendor', 'ticket', 'xiangqi'])
    for (const { tag } of marked) expect(tag).not.toMatch(/data-hand|data-gem|data-hold|class="(hand|mine|own|keep|purse|rack)/)
  })
})

describe('发出去之前', () => {
  let sent: Array<Spot | null>, sender: HandSender, market: HTMLElement, mine: HTMLElement
  beforeEach(() => {
    vi.useFakeTimers()
    market = put(root, [100, 100, 200, 100], { 'data-open-zone': 'card-1-2' })
    mine = put(root, [100, 600, 400, 100], { class: 'hand', 'data-hand': '3' })
    sent = []
    sender = new HandSender('splendor', root, (s) => sent.push(s))
    sender.start()
  })
  afterEach(() => sender.stop())
  it('公共牌上发比例，自己手牌上一条都不发', () => {
    market.dispatchEvent(point('pointermove', 150, 175))
    vi.advanceTimersByTime(10)
    expect(sent).toEqual([{ z: 'card-1-2', x: 0.25, y: 0.75 }])
    vi.advanceTimersByTime(2000)
    sent.length = 0
    for (let i = 0; i < 40; i++) { mine.dispatchEvent(point('pointermove', 110 + i * 9, 650)); vi.advanceTimersByTime(30) }
    expect(sent).toEqual([])
  })
  it('每秒最多 8 条，停 1 秒收手，之后没有定时器', () => {
    for (let i = 0; i < 120; i++) { market.dispatchEvent(point('pointermove', 101 + i * 1.6, 150)); vi.advanceTimersByTime(1000 / 60) }
    expect(sent.length).toBeGreaterThan(12)
    expect(sent.length).toBeLessThanOrEqual(17)
    vi.advanceTimersByTime(1300)
    expect(sent.at(-1)).toBeNull()
    expect(sent.filter((s) => s === null)).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(0)
  })
  it('移出牌桌立刻收手；滑过两张牌之间的缝隙不算离开', () => {
    put(root, [310, 100, 200, 100], { 'data-open-zone': 'card-1-3' })
    market.dispatchEvent(point('pointermove', 290, 150)); vi.advanceTimersByTime(130)
    root.dispatchEvent(point('pointermove', 305, 150)); vi.advanceTimersByTime(140)
    root.dispatchEvent(point('pointermove', 320, 150)); vi.advanceTimersByTime(260)
    expect(sent.map((s) => s?.z)).toEqual(['card-1-2', 'card-1-3'])
    root.dispatchEvent(point('pointerleave', 1200, 150)); vi.advanceTimersByTime(130)
    expect(sent.at(-1)).toBeNull()
  })
  it('从手牌里按住往外拖，经过公共牌也不发；松手后恢复', () => {
    mine.dispatchEvent(point('pointerdown', 200, 650, { buttons: 1, pointerType: 'touch' }))
    for (let y = 640; y > 110; y -= 20) { mine.dispatchEvent(point('pointermove', 200, y, { buttons: 1, pointerType: 'touch' })); vi.advanceTimersByTime(30) }
    expect(sent).toEqual([])
    mine.dispatchEvent(point('pointerup', 200, 120, { pointerType: 'touch' }))
    market.dispatchEvent(point('pointerdown', 200, 150, { buttons: 1, pointerType: 'touch' })); vi.advanceTimersByTime(130)
    expect(sent.at(-1)?.z).toBe('card-1-2')
    market.dispatchEvent(point('pointerup', 200, 150, { pointerType: 'touch' })); vi.advanceTimersByTime(130)
    expect(sent.at(-1)).toBeNull()
  })
  it('自己的弹层盖在公共牌上时不发；没点名的区域名不发', () => {
    const sheet = put(root, [0, 0, 600, 400], { class: 'sheet' })
    sheet.dispatchEvent(point('pointermove', 150, 150)); vi.advanceTimersByTime(130)
    sheet.remove()
    const odd = put(root, [700, 100, 100, 100], { 'data-open-zone': 'my-hand' })
    odd.dispatchEvent(point('pointermove', 750, 150)); vi.advanceTimersByTime(130)
    expect(sent).toEqual([])
  })
  it('停用时把手收回来，之后不再听', () => {
    market.dispatchEvent(point('pointermove', 150, 150)); vi.advanceTimersByTime(130)
    sender.stop()
    expect(sent.at(-1)).toBeNull()
    market.dispatchEvent(point('pointermove', 180, 150)); vi.advanceTimersByTime(500)
    expect(sent).toHaveLength(2)
  })
})

describe('换算到我的屏幕', () => {
  it('同名区域大小不同也落在同一张牌的同一处', () => {
    put(root, [500, 40, 80, 60], { 'data-open-zone': 'card-1-2' })
    expect(placeOf(root, { z: 'card-1-2', x: 0.25, y: 0.75 })).toEqual({ x: 520, y: 85 })
    expect(placeOf(root, { z: 'card-0-0', x: 0.5, y: 0.5 })).toBeNull()
  })
  it('象棋：两边棋盘倒着摆、留边不同，指的还是同一个格子', () => {
    const red = put(root, [0, 0, 900, 1100], { 'data-open-zone': 'board', 'data-open-frame': '0 0.05 1 0.9' })
    const spot = spotAt('xiangqi', root, 90, 154)!
    expect(spot).toEqual({ z: 'board', x: 0.1, y: 0.1 })
    red.remove()
    put(root, [100, 100, 450, 500], { 'data-open-zone': 'board', 'data-open-frame': '0 0 1 1', 'data-open-turn': '' })
    expect(placeOf(root, spot)).toEqual({ x: 505, y: 550 })
  })
  it('被盖住就不显示', () => {
    put(root, [100, 100, 100, 100], { 'data-open-zone': 'center' })
    put(root, [100, 100, 100, 100], { class: 'sheet' })
    expect(placeOf(root, { z: 'center', x: 0.5, y: 0.5 })).toBeNull()
  })
  it('别人发来的怪数据不认', () => {
    for (const bad of [undefined, 1, 'x', {}, { z: 'board' }, { z: 'hand', x: 0, y: 0 }, { z: 'board', x: NaN, y: 0 }, { z: 'board', x: '1', y: 0 }]) expect(parseSpot('gomoku', bad)).toBeUndefined()
    expect(parseSpot('gomoku', null)).toBeNull()
    expect(parseSpot('gomoku', { z: 'board', x: 9, y: -3 })).toEqual({ z: 'board', x: 1, y: 0 })
  })
})

describe('影子', () => {
  function table(kind = 'gomoku', seats = 10) {
    const handlers: Array<(data: unknown, from: string, name: string) => void> = [], relay = vi.fn(), muted = reactive(new Set<string>()), sending = ref(false)
    const conn = { room: { you: 'u:0', info: { seats: Array.from({ length: seats }, (_, seat) => ({ seat, id: `u:${seat}`, kind: 'human', name: `P${seat}` })) } }, relay, onRelay: (_: string, fn: any) => { handlers.push(fn); return () => {} } } as unknown as RoomConnection
    put(root, [0, 0, 600, 600], { 'data-open-zone': 'board' })
    const app = createApp({ render: () => h(HandsLayer, { conn, kind, root, sending: sending.value, muted }) }), host = document.createElement('div')
    app.mount(host)
    return { say: (data: unknown, from: string) => handlers[0]!(data, from, from), shown: () => host.querySelectorAll('.reach:not(.reach-leave-active)').length, app, host, muted, relay, sending }
  }
  it('只显示坐着的人，最多 7 只；收手、屏蔽、断线都会消失，停稳后没有循环', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] })
    const t = table(), at = { z: 'board', x: 0.5, y: 0.5 }
    t.say(at, 'g:看客'); t.say(at, 'u:0'); t.say({ z: 'hand', x: 0, y: 0 }, 'u:1'); await nextTick()
    expect(t.shown()).toBe(0)
    for (let i = 1; i < 10; i++) t.say(at, `u:${i}`)
    await nextTick()
    expect(t.shown()).toBe(7)
    expect(t.host.querySelector('.hands')!.getAttribute('aria-hidden')).toBe('true')
    t.muted.add('u:1'); await nextTick(); await nextTick()
    t.say(null, 'u:2'); await nextTick()
    vi.advanceTimersByTime(1500)
    // 弹簧停稳：剩下的只有五只手各自的断线计时，没有动画帧
    expect(vi.getTimerCount()).toBe(5)
    expect(t.host.querySelector<HTMLElement>('.reach')!.style.transform).toBe('translate(300.0px,300.0px)')
    vi.advanceTimersByTime(1500); await nextTick()
    vi.advanceTimersByTime(300)
    expect([t.shown(), vi.getTimerCount()]).toEqual([0, 0])
    t.app.unmount()
  })
  it('不该发的时候一条都不发（观战、一起暗选），该发时才接上指针', async () => {
    vi.useFakeTimers()
    const t = table(), board = root.querySelector('[data-open-zone]')!
    board.dispatchEvent(point('pointermove', 300, 300)); vi.advanceTimersByTime(300)
    expect(t.relay).not.toHaveBeenCalled()
    t.sending.value = true; await nextTick()
    board.dispatchEvent(point('pointermove', 300, 300)); vi.advanceTimersByTime(10)
    expect(t.relay).toHaveBeenCalledWith('hand', { z: 'board', x: 0.5, y: 0.5 })
    t.app.unmount()
    expect(t.relay).toHaveBeenLastCalledWith('hand', null)
  })
})

describe('房规开关', () => {
  it('没有这个键算开；只有明确关掉才关', () => expect([undefined, null, {}, { hands: true }, { hands: false }].map((o) => handsOn(o as any))).toEqual([true, true, true, true, false]))
  it('进引擎之前拿掉；德州扑克自己的 hands 是打几手，要留着', () => {
    const plain = { first: 'host' }
    expect(rulesOnly({ first: 'host', hands: false })).toEqual({ first: 'host' })
    expect(rulesOnly(plain)).toBe(plain)
    expect(rulesOnly({ stack: 1000, hands: 10 })).toEqual({ stack: 1000, hands: 10 })
  })
  it('单机、联机开局和复盘给引擎的选项里都没有它', async () => {
    const module = (await loadGame('gomoku')) as GameModule, got: any[] = [], real = module.engine.init
    const spied = { ...module, engine: { ...module.engine, init: (...a: Parameters<typeof real>) => { got.push(a[2]); return real(...a) } } } as GameModule
    const players: PlayerInfo[] = [0, 1].map((seat) => ({ seat, id: `u:${seat}`, name: `P${seat}`, avatar: null, kind: 'human', difficulty: 'normal', connected: true, autopilot: false }))
    new LocalSession('gomoku', spied, players, { first: 'host', undo: true, hands: false }).dispose()
    rebuild(spied, { players, seed: 1, options: { first: 'host', hands: true }, startedAt: 0, log: [] })
    const handlers = new Map<string, (m: any) => void>()
    const conn = { isHost: true, mySeat: 0, now: () => 0, send: () => true, status: {}, room: { you: 'u:0', info: { status: 'playing', round: 1, options: { first: 'host', hands: false }, seats: players } }, on: (t: string, fn: any) => { handlers.set(t, fn); return () => {} } }
    const online = new OnlineSession('gomoku', spied, conn as unknown as RoomConnection)
    handlers.get('host')!({ t: 'host', status: 'playing', version: 0, seed: 1, state: null, pending: [] })
    online.dispose()
    expect(got).toHaveLength(3)
    for (const o of got) expect(o).toEqual({ first: 'host', undo: true })
  })
  it('只在传了 hands 时多一条开关，默认开；关掉写 false，不动别的选项', async () => {
    const model = ref<Record<string, any>>({ undo: true }), on = ref(false), host = document.createElement('div')
    const app = createApp({ render: () => h(GameOptions, { fields: [], hands: on.value, modelValue: model.value, 'onUpdate:modelValue': (v: any) => { model.value = { ...v } } }) })
    app.mount(host)
    expect(host.querySelector('[role=switch]')).toBeNull()
    on.value = true; await nextTick()
    const toggle = host.querySelector<HTMLElement>('[role=switch]')!
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    toggle.click(); await nextTick()
    expect(model.value).toEqual({ undo: true, hands: false })
    expect(host.querySelector('[role=switch]')!.getAttribute('aria-checked')).toBe('false')
    app.unmount()
  })
})
