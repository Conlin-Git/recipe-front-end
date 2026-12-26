// @vitest-environment jsdom
import { createApp, nextTick } from 'vue'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { seats } from './helpers'
import { engine } from '../../src/games/mahjong/engine'
import { defaults } from '../../src/games/mahjong/settings'
import { visibleMeld, waitsAfter } from '../../src/games/mahjong/preview'
import View from '../../src/games/mahjong/View.vue'

vi.hoisted(() => {
  Object.assign(globalThis, {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
  })
})
vi.mock('../../src/design-system/sound', () => ({ play() {}, vibrate() {} }))
afterEach(() => vi.restoreAllMocks())

function table() {
  const s = engine.init(seats(4), 235, { ...defaults, region: 'guangdong' }, 0)
  s.players[0]!.hand = [0, 1, 2, 3, 4, 5, 9, 10, 11, 18, 19, 20, 31, 31]
  s.drawn = 31
  return s
}

it('弃牌也在可见牌内，已胡牌和翻鬼指示牌各扣一次，绝张不列出', () => {
  const s = table(), before = structuredClone(s)
  expect(waitsAfter(s, 0, 13)).toEqual([{ tile: 31, unseen: 2, selfOnly: false }])
  expect(s).toEqual(before)
  s.wonTiles.push(31)
  expect(waitsAfter(s, 0, 13)[0]?.unseen).toBe(1)
  s.indicator = 31
  expect(waitsAfter(s, 0, 13)).toEqual([])
})

it('牌墙顺序、对家手牌或暗杠内容对提示无影响，公开牌和副露会扣减', () => {
  const s = table()
  s.players[0]!.hand[13] = 30
  s.players[1]!.hand = [31, 31]
  s.players[1]!.melds = [{ kind: 'hidden', tiles: [30, 30, 30, 30] }]
  expect(visibleMeld(s.players[1]!.melds[0]!, false)).toEqual([-1, -1, -1, -1])
  expect(waitsAfter(s, 0, 13)).toEqual(waitsAfter(engine.view!(s, 0), 0, 13))
  expect(waitsAfter(s, 0, 13)[0]?.unseen).toBe(3)
  s.players[1]!.hand = []
  s.players[1]!.river = [31]
  expect(waitsAfter(s, 0, 13)[0]?.unseen).toBe(2)
  s.players[1]!.river = []
  s.players[1]!.melds = [{ kind: 'pong', tiles: [31, 31, 31] }]
  expect(waitsAfter(s, 0, 13)).toEqual([])
})

it('推倒胡、过手胡、鸡胡只许自摸依房规判断；无可摸牌、旁观与非法弃牌没有推荐', () => {
  const s = table()
  s.options.style = 'push'
  expect(waitsAfter(s, 0, 13)[0]?.selfOnly).toBe(true)
  s.options.receive = 'all'
  expect(waitsAfter(s, 0, 13)[0]?.selfOnly).toBe(false)
  s.players[0]!.passed = 2
  expect(waitsAfter(s, 0, 13)[0]?.selfOnly).toBe(true)
  s.players[0]!.passed = 0
  s.players[0]!.hand.splice(0, 3, 3, 3, 3)
  s.options.chicken = 'self'
  expect(waitsAfter(s, 0, 13)[0]?.selfOnly).toBe(true)
  expect(waitsAfter(s, 1, 0)).toEqual([])
  expect(waitsAfter(s, 0, 14)).toEqual([])
  expect(waitsAfter(engine.view!(s, null), 0, 13)).toEqual([])
  s.wall = []
  expect(waitsAfter(s, 0, 13)).toEqual([])
})

function mount(s = table()) {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1080)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(730)
  const root = document.body.appendChild(document.createElement('div'))
  const dispatch = vi.fn()
  const session = { players: seats(4), mySeat: 0, mode: 'online', state: engine.view!(s, 0), isMyTurn: true,
    active: [0], busy: false, result: null, dispatch, onEvents: () => () => {} }
  const app = createApp(View, { session })
  app.mount(root)
  onTestFinished(() => { app.unmount(); root.remove() })
  return { root, dispatch }
}
const key = (key: string, target: Element = document.body) => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))

it('左右键选牌，Esc 取消，回车出牌，输入框与弹窗内不响应快捷键', async () => {
  const { root, dispatch } = mount()
  await nextTick()
  expect(root.querySelectorAll('[data-table-keep]')).toHaveLength(2)
  key('ArrowRight')
  await nextTick()
  expect(root.querySelector('.chosen')?.getAttribute('aria-label')).toBe('1万')
  key('Escape')
  key('ArrowLeft')
  await nextTick()
  expect(root.querySelector('.chosen.drawn')).not.toBeNull()
  expect(root.querySelector('.preview')?.textContent).toContain('中×2')
  const input = root.appendChild(document.createElement('input'))
  key('Enter', input)
  root.querySelector<HTMLButtonElement>('.preview')!.click()
  await nextTick()
  expect(document.querySelector('[role=dialog]')?.textContent).toContain('可接炮')
  key('Enter')
  expect(dispatch).not.toHaveBeenCalled()
  document.querySelector<HTMLButtonElement>('[aria-label=关闭]')!.click()
  await nextTick()
  key('Enter')
  expect(dispatch).toHaveBeenCalledWith({ type: 'discard', tile: 31 })
})

it('明碰展开三枚，别人暗杠只显示背面；提示只选牌，不代打', async () => {
  const s = table()
  s.players[0]!.hand[13] = 30
  s.drawn = 30
  s.players[1]!.melds = [{ kind: 'hidden', tiles: [21, 21, 21, 21] }, { kind: 'pong', tiles: [24, 24, 24] }]
  const { root, dispatch } = mount(s)
  await nextTick()
  expect(root.querySelectorAll('.sets.right .back')).toHaveLength(4)
  expect(root.querySelectorAll('.sets.right svg')).toHaveLength(3)
  root.querySelector<HTMLButtonElement>('.hint')!.click()
  await nextTick()
  expect(root.querySelectorAll('.chosen')).toHaveLength(1)
  expect(dispatch).not.toHaveBeenCalled()
})
