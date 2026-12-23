import { describe, expect, it } from 'vitest'
import { decode, DEMOS, encode } from '../../src/components/toys/beat'
import { blank, flood } from '../../src/components/toys/pixel'
import { parseUrl, targetOf, WatchSync, type WatchState } from '../../src/games/watch/sync'

describe('节拍器分享链接', () => {
  it('编码后可以原样还原', () => { for (const { song } of DEMOS) { const text = encode(song); expect(text.length).toBeLessThan(48); expect(decode(`#${text}`)).toEqual(song) } })
  it('损坏或恶意的 hash 一律忽略', () => { for (const bad of ['', '#', '#1.zz', `#1.${'0'.repeat(32)}.999.99`, '#javascript:alert(1)']) expect(decode(bad)).toBeNull() })
  it('速度限制在可用范围', () => { expect(decode(`1.${'0'.repeat(32)}.999.00`)!.bpm).toBe(200) })
})
describe('像素画填充', () => {
  it('不会越过边界，也不会从一行末尾漏到下一行', () => {
    const cells = blank(4)
    for (const i of [2, 6, 10, 14]) cells[i] = 1
    const out = flood(cells, 4, 0, 5)
    expect([...out]).toEqual([5, 5, 1, -1, 5, 5, 1, -1, 5, 5, 1, -1, 5, 5, 1, -1])
    expect(cells[0]).toBe(-1)
  })
})
describe('放映室同步', () => {
  const base: WatchState = { rev: 3, source: { kind: 'url', url: 'https://a.example/v.mp4' }, paused: false, position: 10, at: 1000, rate: 1.5, open: false }
  /** 只实现同步用到的部分 */
  function room(host: string, you: string) {
    const sent: Array<{ data: unknown; to?: string }> = []
    let handler: (data: unknown, from: string) => void = () => {}
    const conn = { room: { info: { host }, you }, get isHost() { return host === you }, now: () => 5000, relay: (_: string, data: unknown, to?: string) => { sent.push({ data, to }); return true }, onRelay: (_: string, fn: typeof handler) => { handler = fn; return () => {} }, on: () => () => {} }
    return { sent, conn: conn as never, push: (data: unknown, from: string) => handler(data, from) }
  }
  it('按服务端时钟推算进度，暂停时不动', () => { expect(targetOf(base, 5000)).toBe(16); expect(targetOf({ ...base, paused: true }, 5000)).toBe(10) })
  it('只接受 http 与 https 链接', () => { expect(parseUrl(' https://x.cn/a.m3u8 ')).toBe('https://x.cn/a.m3u8'); for (const bad of ['javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,x', '不是链接']) expect(parseUrl(bad)).toBeNull() })
  it('房主关闭共同控制后，忽略其他人的操作', () => {
    const r = room('h', 'me'), sync = new WatchSync(r.conn)
    r.push({ k: 'state', state: base }, 'h')
    expect(sync.state.rev).toBe(3)
    r.push({ k: 'state', state: { ...base, rev: 9, paused: true } }, 'other')
    expect(sync.state.rev).toBe(3)
    sync.update({ paused: true })
    expect(sync.state.paused).toBe(false)
  })
  it('拒绝格式不对的状态，旧版本不会覆盖新版本', () => {
    const r = room('h', 'me'), sync = new WatchSync(r.conn)
    r.push({ k: 'state', state: { ...base, source: { kind: 'url', url: 'javascript:1' } } }, 'h')
    expect(sync.state.source).toBeNull()
    r.push({ k: 'state', state: { ...base, rev: 5 } }, 'h')
    r.push({ k: 'state', state: { ...base, rev: 4, position: 99 } }, 'h')
    expect(sync.state.position).toBe(10)
  })
  it('新来的人询问时由房主回答', () => {
    const r = room('me', 'me'), sync = new WatchSync(r.conn)
    sync.update({ source: { kind: 'file', name: 'a.mp4', size: 5 } })
    r.sent.length = 0
    r.push({ k: 'ask' }, 'new')
    expect(r.sent).toHaveLength(1)
    expect(r.sent[0]!.to).toBe('new')
  })
})
