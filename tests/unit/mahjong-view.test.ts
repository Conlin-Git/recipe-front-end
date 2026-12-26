// @vitest-environment jsdom
import { expect, it, vi, onTestFinished } from 'vitest'
import { createApp, h, nextTick, reactive } from 'vue'
import { seats } from './helpers'
import GameOptions from '../../src/components/games/GameOptions.vue'
import View from '../../src/games/mahjong/View.vue'
import { options, defaults } from '../../src/games/mahjong/settings'
import { engine } from '../../src/games/mahjong/engine'
import { faces } from '../../src/games/mahjong/faces'

vi.hoisted(() => {
  Object.assign(globalThis, {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
  })
})
vi.mock('../../src/design-system/sound', async load => ({ ...await load<object>(), play() {}, vibrate() {} }))

function mount(app: ReturnType<typeof createApp>) {
  const root = document.body.appendChild(document.createElement('div'))
  app.mount(root)
  onTestFinished(() => { app.unmount(); root.remove() })
  return root
}
it('切换地区和赖子时收起无关房规，切回来保留自选值', async () => {
  const model = reactive({ ...defaults, ghost: 'red', wind: false })
  const root = mount(createApp(GameOptions, { fields: options, modelValue: model }))
  const choose = async (name: string) => {
    const buttons = root.querySelectorAll<HTMLButtonElement>('[role="radio"]')
    ;[...buttons].find(b => b.textContent?.includes(name))!.click()
    await nextTick()
  }
  expect(root.textContent).toContain('换三张')
  expect(root.textContent).not.toContain('呼叫转移')
  await choose('广东麻将')
  expect(root.textContent).toContain('赖子玩法')
  expect(root.textContent).toContain('无鬼加倍')
  expect(root.textContent).not.toContain('换三张')
  model.ghost = 'none'
  await nextTick()
  expect(root.textContent).not.toContain('无鬼加倍')
  await choose('四川麻将')
  expect(model.wind).toBe(false)
  expect(root.textContent).toContain('龙七对')
})
for (const [width,height,seat] of [[390,690,0],[740,350,0],[1310,740,0],[390,690,null]] as const) {
  it(width + ' × ' + height + ' · ' + (seat === null ? '观战不露手牌' : '选牌和打出'), async () => {
    const w = vi.spyOn(HTMLElement.prototype,'clientWidth','get').mockReturnValue(width)
    const h = vi.spyOn(HTMLElement.prototype,'clientHeight','get').mockReturnValue(height)
    onTestFinished(() => { w.mockRestore(); h.mockRestore() })
    const players = seats(4)
    const s = engine.init(players, 4881, { ...defaults, region: 'guangdong', ghost: 'red' }, 0)
    const dispatch = vi.fn()
    const session = { players, mySeat: seat, mode: 'online', state: engine.view!(s, seat), isMyTurn: seat === 0,
      active: engine.active(s), busy: false, result: null, dispatch, onEvents: () => () => {} }
    const root = mount(createApp(View, { session }))
    await nextTick()
    expect(!!root.querySelector('.wide')).toBe(width>height)
    expect(!!root.querySelector('.desktop')).toBe(width>1000)
    expect(root.querySelectorAll('.place')).toHaveLength(4)
    if (seat === null) {
      expect(root.querySelectorAll('.piece')).toHaveLength(0)
      expect(root.textContent).toContain('观战时手牌保密')
      return
    }
    expect(root.querySelectorAll('.piece svg')).toHaveLength(14)
    const first = root.querySelector<HTMLButtonElement>('.piece')!
    first.click()
    await nextTick()
    expect(first.getAttribute('aria-pressed')).toBe('true')
    first.click()
    expect(dispatch).toHaveBeenCalledWith({ type: 'discard', tile: s.players[0]!.hand[0] })
  })
}
it('34 种手绘牌面各不相同，不依赖终端的麻将字体', () => {
  expect(new Set(faces.map(face => JSON.stringify(face))).size).toBe(34)
})
