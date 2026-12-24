// @vitest-environment jsdom
/** 复制与分享：剪贴板接口不能用时的降级、邀请文案里绝不带密码、海报上写什么、信封只拆一次。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { letterOpened, rememberLetter } from '../../src/utils/letters'
import { copyText, inviteLines, inviteLink, inviteOf, inviteText, recipeText, sharePanel } from '../../src/utils/share'

const room = (over: object = {}) => ({
  code: 'K7M9P2', host: 'u:1', hasPassword: false, spectators: [{ id: 'u:9', name: '看客', avatar: null }],
  seats: [{ seat: 0, id: 'u:2', kind: 'human', name: '小麦' }, { seat: 1, id: 'u:1', kind: 'human', name: '阿福' }, ...[2, 3, 4].map((seat) => ({ seat, id: `ai:${seat}`, kind: 'empty', name: '' }))],
  ...over,
}) as never
const META = { id: 'lasvegas', name: '拉斯维加斯', tagline: '押骰子抢钞票' }

describe('复制', () => {
  let copied: string[] = [], state: { readOnly: boolean; active: boolean; selected: string } | null = null
  const legacy = vi.fn(() => {
    const box = document.activeElement as HTMLTextAreaElement
    state = { readOnly: box.readOnly, active: box.tagName === 'TEXTAREA', selected: box.value.slice(box.selectionStart, box.selectionEnd) }
    copied.push(state.selected)
    return true
  })
  const clipboard = (writeText: unknown) => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: writeText ? { writeText } : undefined })
  beforeEach(() => { copied = []; state = null; legacy.mockClear(); (document as unknown as { execCommand: unknown }).execCommand = legacy })
  afterEach(() => { clipboard(undefined); document.body.replaceChildren(); vi.useRealTimers() })

  it('剪贴板接口能用就用它，不动页面', async () => {
    const write = vi.fn(async () => {})
    clipboard(write)
    expect(await copyText('你好')).toBe(true)
    expect(write).toHaveBeenCalledWith('你好')
    expect(legacy).not.toHaveBeenCalled()
  })
  it.each([['没有这个接口', undefined], ['被拒绝', async () => { throw new DOMException('denied', 'NotAllowedError') }]])('%s：换成只读文本框，复制完不留痕迹、焦点放回去', async (_, write) => {
    clipboard(write)
    document.body.innerHTML = '<input id="name" />'
    const input = document.querySelector('input')!
    input.focus()
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    expect(await copyText('第一行\n第二行 🪵')).toBe(true)
    expect(copied).toEqual(['第一行\n第二行 🪵'])
    expect(state).toEqual({ readOnly: true, active: true, selected: '第一行\n第二行 🪵' }) // 只读：iPhone 不弹键盘
    expect(document.querySelector('textarea')).toBeNull()
    expect(document.activeElement).toBe(input)
    expect(scroll).not.toHaveBeenCalled()
  })
  it('接口既不成功也不报错：等一秒换老办法', async () => {
    vi.useFakeTimers()
    clipboard(() => new Promise(() => {}))
    const result = copyText('x')
    await vi.advanceTimersByTimeAsync(1000)
    expect(await result).toBe(true)
    expect(copied).toEqual(['x'])
  })
  it('两种都不行：如实返回 false', async () => {
    clipboard(undefined)
    legacy.mockReturnValueOnce(false)
    expect(await copyText('x')).toBe(false)
    legacy.mockImplementationOnce(() => { throw new Error('not supported') })
    expect(await copyText('x')).toBe(false)
    expect(document.querySelector('textarea')).toBeNull()
  })
  it('系统分享：电脑上不弹；取消不算失败；打不开就该改用复制', async () => {
    const share = vi.fn(async () => {})
    Object.defineProperty(navigator, 'share', { configurable: true, value: share })
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    expect(await sharePanel({ url: 'x' })).toBe(false)
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    expect(await sharePanel({ url: 'x' })).toBe(true)
    share.mockRejectedValueOnce(new DOMException('', 'AbortError') as never)
    expect(await sharePanel({ url: 'x' })).toBe(true)
    share.mockRejectedValueOnce(new DOMException('', 'NotAllowedError') as never)
    expect(await sharePanel({ url: 'x' })).toBe(false)
    vi.unstubAllGlobals()
  })
  it('全站不再各写各的复制', () => {
    const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : /\.(vue|ts)$/.test(f) ? [p] : [] })
    expect(files('src').filter((f) => /clipboard\??\.writeText|execCommand/.test(readFileSync(f, 'utf8')))).toEqual(['src/utils/share.ts'])
  })
})

describe('邀请文案', () => {
  it('写座位数，不写来了几个；没有密码时不提密码', () => {
    expect(inviteText(inviteOf(room(), META))).toBe([
      '🪵【方桌开桌】阿福 邀你来玩《拉斯维加斯》', '🪑 5 人桌 · 房间码：K7M9P2', '👇 点链接直接入座，不用下载：', `${location.origin}/games/lasvegas?room=K7M9P2`,
    ].join('\n'))
  })
  it('有密码：只说找房主要，密码不会出现在文案、链接和海报里', async () => {
    const secret = 'hunter-2486'
    // 就算有人把密码塞进房间信息，也带不出来
    const invite = inviteOf(room({ hasPassword: true, password: secret, options: { password: secret } }), META)
    const { inviteFacts } = await import('../../src/utils/invitePoster')
    const facts = inviteFacts(invite, new Date(2026, 11, 24, 20, 5).getTime())
    expect(inviteText(invite)).toContain('🔑 房间有密码，进来前找房主要')
    expect(facts.locked).toBe('房间有密码，进来前找房主要')
    for (const text of [JSON.stringify(invite), inviteText(invite), inviteLines(invite), inviteLink(invite), JSON.stringify(facts)]) expect(text).not.toContain(secret)
  })
  it('房主在观战也认得出；找不到名字时写朋友', () => {
    expect(inviteOf(room({ host: 'u:9' }), META).host).toBe('看客')
    expect(inviteOf(room({ host: 'u:404' }), META).host).toBe('朋友')
  })
  it('海报写明游戏、房间码、几人桌和开桌时间；开桌时间由关闭时刻倒推，推不出就用现在', async () => {
    const { inviteFacts, openedAt } = await import('../../src/utils/invitePoster')
    const facts = inviteFacts(inviteOf(room(), META), new Date(2026, 11, 24, 20, 5).getTime())
    expect([facts.host, facts.game, facts.code, ...facts.chips, facts.locked]).toEqual(['阿福 邀你来玩', '《拉斯维加斯》', 'K7M9P2', '5 人桌', '12 月 24 日 20:05 开桌', ''])
    expect(facts.link).toBe(`${location.origin}/games/lasvegas?room=K7M9P2`)
    const now = 1_800_000_000_000, hour = 3600_000
    expect(openedAt(now + 5.5 * hour, now)).toBe(now - hour / 2)
    expect(openedAt(now + 7 * hour, now)).toBe(now)
    expect(openedAt(undefined, now)).toBe(now)
  })
  it('菜谱文案', () => { expect(recipeText({ id: 50321, title: '番茄炒蛋' })).toBe(`🍳【方桌厨房】今晚试试「番茄炒蛋」？\n做法与配料都整理好了，点开直接看：\n${location.origin}/recipe/50321`) })
})

it('信封按房间记，拆过不再出现；记录坏了也不出错，最多留 40 条', () => {
  localStorage.clear()
  expect(letterOpened('AAAAAA')).toBe(false)
  rememberLetter('AAAAAA')
  expect([letterOpened('AAAAAA'), letterOpened('BBBBBB')]).toEqual([true, false])
  for (let i = 0; i < 60; i++) rememberLetter(`C${i}`)
  expect(JSON.parse(localStorage.getItem('fz_letters')!)).toHaveLength(40)
  localStorage.setItem('fz_letters', '{坏的')
  expect(letterOpened('AAAAAA')).toBe(false)
  rememberLetter('AAAAAA')
  expect(letterOpened('AAAAAA')).toBe(true)
})
