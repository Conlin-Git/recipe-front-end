// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { RoomConnection } from '../../src/games/core/connection'
import { LocalSession, OnlineSession } from '../../src/games/core/session'

class Wire {
  static OPEN = 1
  static current: Wire
  readyState = 1
  messages: Array<{ t: string; cid?: string }> = []
  onopen?: () => void
  onclose?: (event: { code: number }) => void
  onping?: () => void
  onmessage?: (event: { data: string }) => void
  constructor() { Wire.current = this }
  close() { this.readyState = 3 }
  send(text: string) {
    const { t, cid } = JSON.parse(text)
    this.messages.push({ t, cid })
    if (t === 'ping') this.onping?.()
  }
  push(packet: object) { this.onmessage?.({ data: JSON.stringify(packet) }) }
  get actions() { return this.messages.filter(m => m.t === 'action') }
}
const game = {
  foresee: () => true,
  engine: {
    init: () => ({ n: 0 }), active: () => [0], validate: () => null, result: () => null,
    reduce: (s: { n: number }) => ({ state: { n: s.n + 1 }, events: [{ type: 'move' }] }),
  },
} as never
const seats = [{ id: 'self', seat: 0, kind: 'human' }]
const room = { code: 'ABC234', kind: 'demo', spectators: [], round: 1, host: 'peer', status: 'playing', seats }
const welcome = { t: 'welcome', you: 'self', room, features: ['dedupe'], version: 1, view: { state: { n: 0 } }, result: null, chat: [] }
const state = { t: 'state', version: 2, round: 1, view: { state: { n: 1 }, events: [{ type: 'move' }] }, result: null }
let conn: RoomConnection
let table: OnlineSession
let wire: Wire
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('WebSocket', Wire)
  conn = new RoomConnection('ABC234', () => '')
  table = new OnlineSession('demo', game, conn)
  wire = Wire.current
  wire.onopen!()
  wire.push(welcome)
})
afterEach(() => { table.dispose(); conn.dispose(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers() })

it('重发的确认只解锁对应动作，同版不重播事件，旧版不覆盖计时与结算', () => {
  const events = vi.fn(), error = vi.fn()
  table.onEvents(events)
  table.onError = error
  table.dispatch('go')
  const ack = wire.actions[0]!.cid
  wire.push(state)
  wire.push({ ...state, ack: 'older' })
  expect(table.busy).toBe(true)
  wire.push({ ...state, ack })
  expect(table.busy).toBe(false)
  wire.push({ ...state, version: 1, view: { state: { n: 0 } }, result: { winners: [0] }, now: 10 })
  expect(events).toHaveBeenCalledOnce()
  expect(table.state.n).toBe(1)
  expect(table.result).toBeNull()
  expect(conn.clockOffset).toBe(0)
  table.dispatch('go')
  wire.push({ t: 'reject', cid: ack, message: '旧动作' })
  expect(table.busy).toBe(true)
  expect(error).not.toHaveBeenCalled()
})

it('直接换局先撤销预览，旧局和等待室残留快照均无效', () => {
  table.dispatch('go')
  expect(table.previewing).toBe(true)
  wire.push({ t: 'room', room: { ...room, round: 2 } })
  expect(table.state).toBeNull()
  expect(table.busy).toBe(false)
  wire.push({ t: 'room', room })
  wire.push(state)
  table.dispatch('go')
  expect(wire.actions).toHaveLength(1)
  expect(conn.room.info?.round).toBe(2)
  wire.push({ ...state, round: 2, version: 1 })
  expect(table.state.n).toBe(1)
  wire.push({ t: 'room', room: { ...room, round: 2, status: 'waiting' } })
  wire.push({ t: 'room', room: { ...room, round: 2 } })
  wire.push({ ...state, round: 2 })
  expect(table.state).toBeNull()
})

it('换座重连不会把原座位的动作发出去，旧连接迟到的回调也不能再握手', () => {
  table.dispatch('go')
  conn.reconnect()
  const next = Wire.current
  wire.onopen!()
  wire.push(state)
  expect(next.messages).toHaveLength(0)
  next.onopen!()
  expect(conn.send({ t: 'action' })).toBe(false)
  next.push({ ...welcome, room: { ...room, seats: [{ ...seats[0], seat: 1 }] } })
  vi.advanceTimersByTime(8100)
  expect(table.mySeat).toBe(1)
  expect(next.actions).toHaveLength(0)
  expect(table.busy).toBe(false)
})

it('接任房主时先处理交接单，重复请求不再推进，新局同序号可用', () => {
  const request = { t: 'request', seq: 1, seat: 0, action: 'go', now: 10, rand: 2 }
  const handover = { t: 'host', status: 'playing', version: 1, state: { n: 0 }, pending: [request] }
  wire.push(handover)
  wire.push({ t: 'room', room: { ...room, host: 'self' } })
  wire.push(request)
  const commits = () => wire.messages.filter(m => m.t === 'commit')
  expect(commits()).toHaveLength(1)
  wire.push({ t: 'room', room: { ...room, host: 'self', round: 2 } })
  wire.push({ ...handover, pending: [] })
  wire.push(request)
  wire.push(request)
  expect(commits()).toHaveLength(2)
})

it('切游戏退桌后，迟到的动作、握手和状态都不会重建旧桌或心跳', () => {
  table.dispatch('go')
  table.dispose()
  wire.push(state)
  table.dispatch('go')
  expect(table.state).toBeNull()
  expect(table.busy || table.previewing).toBe(false)
  expect(wire.actions).toHaveLength(1)
  conn.dispose()
  wire.onopen!()
  wire.push(welcome)
  expect(conn.status.phase).toBe('closed')
  expect(vi.getTimerCount()).toBe(0)
})

it('单机暂停与退桌后拒绝迟到的动作和悔棋', () => {
  const solo = new LocalSession('demo', game, seats as never, {})
  solo.dispatch('go')
  solo.pause()
  solo.dispatch('go')
  expect(solo.state.n).toBe(1)
  solo.undo()
  expect(solo.state.n).toBe(1)
  solo.resume()
  solo.dispatch('go')
  solo.dispose()
  solo.undo()
  expect(solo.state.n).toBe(2)
})

function visibility() {
  const hidden = vi.spyOn(document, 'hidden', 'get')
  return (value: boolean) => {
    hidden.mockReturnValue(value)
    document.dispatchEvent(new Event('visibilitychange'))
  }
}

it('后台暂停主动心跳，仍同步牌局、应答服务器；回前台同步回复不触发误重连', () => {
  const hide = visibility()
  const pings = () => wire.messages.filter(m => m.t === 'ping')
  hide(true)
  vi.advanceTimersByTime(90_000)
  expect(pings()).toHaveLength(0)
  wire.push(state)
  wire.push({ t: 'probe' })
  expect(table.state.n).toBe(1)
  expect(pings()).toHaveLength(1)
  wire.onping = () => wire.push({ t: 'pong' })
  hide(false)
  window.dispatchEvent(new Event('online'))
  expect(pings()).toHaveLength(2)
  vi.advanceTimersByTime(26_000)
  expect(Wire.current).toBe(wire)
  expect(pings()).toHaveLength(3)
})

it.each([true, false])('后台断线或带着重试计时器切走，都只在恢复后重连一次（先切走 %s）', hiddenFirst => {
  const hide = visibility()
  if (hiddenFirst) hide(true)
  wire.onclose!({ code: 1006 })
  if (!hiddenFirst) hide(true)
  window.dispatchEvent(new Event('online'))
  vi.advanceTimersByTime(90_000)
  expect(Wire.current).toBe(wire)
  hide(false)
  const next = Wire.current
  expect(next).not.toBe(wire)
  window.dispatchEvent(new Event('online'))
  next.onopen!()
  next.push(welcome)
  vi.advanceTimersByTime(12_500)
  expect(Wire.current).toBe(next)
  expect(conn.status.phase).toBe('open')
})

it.each(['{', 'null', '{"t":7}', '{"t":"room","room":{}}'])('损坏的消息不进入牌局，清理当前连接后退避重连 %s', data => {
  expect(() => wire.onmessage!({ data })).not.toThrow()
  expect(conn.status.phase).toBe('reconnecting')
  wire.push(state)
  expect(table.state.n).toBe(0)
  vi.advanceTimersByTime(700)
  expect(Wire.current).not.toBe(wire)
})

it('握手中切后台再返回只保留一条连接，超时无 welcome 后可以自救', () => {
  const hide = visibility()
  conn.reconnect()
  const next = Wire.current
  hide(true)
  vi.advanceTimersByTime(1000)
  hide(false)
  expect(Wire.current).toBe(next)
  vi.advanceTimersByTime(12_000)
  expect(Wire.current).not.toBe(next)
})

it('切到后台期间出手持续没有确认，恢复时补一次换线并重发同一编号', () => {
  const hide = visibility()
  table.dispatch('go')
  const cid = wire.actions[0]!.cid
  hide(true)
  vi.advanceTimersByTime(17_000)
  expect(Wire.current).toBe(wire)
  hide(false)
  const next = Wire.current
  expect(next).not.toBe(wire)
  next.onopen!()
  next.push(welcome)
  window.dispatchEvent(new Event('online'))
  expect(next.actions).toEqual([{ t: 'action', cid }])
  expect(next.messages.some(m => m.t === 'ping')).toBe(false)
  next.push({ ...state, ack: cid })
  expect(table.busy).toBe(false)
})

it('可见页面长时间休眠，迟到的心跳会先确认连接是否还活着', () => {
  wire.onping = () => wire.push({ t: 'pong' })
  vi.setSystemTime(Date.now() + 100_000)
  vi.advanceTimersByTime(29_000)
  expect(Wire.current).toBe(wire)
  expect(wire.messages.filter(m => m.t === 'ping')).toHaveLength(1)
})

it('裁判重试或其他消息报错不能取消待确认的动作，拒绝必须匹配编号', () => {
  wire.push({ ...welcome, features: ['dedupe', 'actionAck'] })
  table.dispatch('go')
  wire.push({ t: 'error', code: 'busy', retrying: true, message: '正在重试' })
  wire.push({ t: 'error', code: 'changed', message: '其他消息' })
  table.dispatch('go')
  expect(wire.actions).toHaveLength(1)
  expect(table.busy).toBe(true)
  wire.push({ t: 'reject', cid: wire.actions[0]!.cid, message: '操作积压' })
  expect(table.busy).toBe(false)
})

it('重连同局恢复版本落后时保留已确认桌面并暂停输入', () => {
  wire.push(state)
  conn.reconnect()
  const next = Wire.current
  next.onopen!()
  next.push(welcome)
  expect(conn.status.fatal).toBe(true)
  expect(table.state.n).toBe(1)
  expect(next.readyState).toBe(3)
  expect(conn.send({ t: 'action' })).toBe(false)
})

it('同一局已结算后回到等待室允许版本归零', () => {
  wire.push(state)
  wire.push({ t: 'room', room: { ...room, status: 'finished' } })
  wire.push({ ...welcome, version: 0, room: { ...room, status: 'waiting' }, view: null })
  expect(conn.status.fatal).toBe(false)
  expect(table.state).toBeNull()
})
