// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive, type App } from 'vue'
import CardFan from '../../src/games/shared/CardFan.vue'

vi.mock('../../src/design-system/sound', () => ({ play: vi.fn() }))
let app: App, resize: () => void
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    constructor(cb: () => void) { resize = cb }
    observe() {}
    disconnect() {}
  })
})
afterEach(() => {
  app.unmount()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  Reflect.deleteProperty(document, 'elementFromPoint')
})

async function mount({ count = 8, width = 180, boxSelect = true, multiple = true, minGap = 30, size = 60, forbidden = '' } = {}) {
  const state = reactive({
    cards: Array.from({ length: count }, (_, i) => String(i)),
    disabled: false,
    selected: [] as string[],
  })
  app = createApp({ render: () => h(CardFan, {
    cards: state.cards, disabled: state.disabled, boxSelect, multiple, minGap, size,
    usable: (card: string) => card !== forbidden, modelValue: state.selected,
    'onUpdate:modelValue': (ids: string[]) => { state.selected = ids },
  }, { card: () => h('span') }) })
  app.mount(document.body.appendChild(document.createElement('div')))
  const fan = document.querySelector<HTMLElement>('.card-fan')!
  Object.defineProperty(fan, 'clientWidth', { value: width })
  resize()
  await nextTick()
  const spread = fan.querySelector<HTMLElement>('.spread')!
  const cards = Array.from(fan.querySelectorAll<HTMLButtonElement>('.held'))
  const w = parseFloat(spread.style.width), height = parseFloat(spread.style.height)
  const start = (width - w) / 2
  fan.getBoundingClientRect = () => new DOMRect(0, 0, width, height + 24)
  spread.getBoundingClientRect = () => new DOMRect(start, 20, w, height)
  for (const btn of cards) {
    const { left, top, width } = btn.style
    btn.getBoundingClientRect = () => new DOMRect(start + parseFloat(left), 20 + parseFloat(top), parseFloat(width), parseFloat(width) * 1.4)
  }
  const hit = (x: number, y: number) => [...cards].reverse().find(b => {
    const r = b.getBoundingClientRect()
    return r.left <= x && x < r.right && r.top <= y && y < r.bottom
  }) ?? fan
  Object.defineProperty(document, 'elementFromPoint', { value: hit, configurable: true })
  const point = (i: number) => {
    const r = cards[i]!.getBoundingClientRect()
    return [r.left + 9, r.top + 9] as const
  }
  const pointer = (phase: string, i: number | readonly [number, number], kind = 'mouse', id = 1) => {
    const [x, y] = typeof i === 'number' ? point(i) : i
    const event = new Event('pointer' + phase, { bubbles: true })
    Object.assign(event, { clientX: x, clientY: y, pointerId: id, pointerType: kind, isPrimary: id === 1, button: 0 })
    hit(x, y).dispatchEvent(event)
  }
  return { state, cards, fan, spread, pointer, point }
}

describe('按桌启用的手牌滑选和框选', () => {
  it('鼠标跨两排只框到指定的列，按牌角排除被覆盖的牌，反向框选可撤销', async () => {
    const { state, cards, pointer, fan } = await mount()
    pointer('down', 1)
    pointer('move', 6)
    await nextTick()
    expect(fan.querySelector('.marquee')).toBeTruthy()
    expect([...fan.querySelectorAll<HTMLElement>('.swept')].map(n => n.dataset.i)).toEqual(['1', '2', '5', '6'])
    expect(state.selected).toEqual([])
    pointer('up', 6)
    cards[1]!.dispatchEvent(new MouseEvent('click', { detail: 1, bubbles: true }))
    expect(state.selected).toEqual(['1', '2', '5', '6'])
    await nextTick()
    expect(fan.querySelector('.marquee')).toBeNull()
    expect(fan.querySelectorAll('.held.on')).toHaveLength(4)
    pointer('down', 6)
    pointer('up', 1)
    expect(state.selected).toEqual([])
  })
  it('掼蛋 27 张双排时框选下排末端，不抬起压在下面的上排第 14 张', async () => {
    const { state, cards, pointer } = await mount({ count: 27, width: 375 })
    const last = cards[26]!.getBoundingClientRect()
    pointer('down', 25)
    pointer('up', [last.right - 2, last.top + 22])
    expect(state.selected).toEqual(['25', '26'])
  })
  it('鼠标从留白拉框时保留框外选择，不选择禁用牌', async () => {
    const { state, pointer } = await mount({ forbidden: '1' })
    state.selected = ['7']
    await nextTick()
    pointer('down', [1, 1])
    pointer('up', 2)
    expect(state.selected).toEqual(['7', '0', '2'])
  })
  it('手指快速跳过多张也连续选中，忽略其他指针，并支持折返取消', async () => {
    const { pointer, state } = await mount({ forbidden: '3' })
    pointer('down', 1, 'touch')
    pointer('move', 7, 'touch', 2)
    pointer('up', 7, 'touch', 2)
    pointer('up', 6, 'touch')
    expect(state.selected).toEqual(['1', '2', '4', '5', '6'])
    await nextTick()
    pointer('down', 1, 'touch')
    pointer('move', 6, 'touch')
    pointer('up', 1, 'touch')
    expect(state.selected).toEqual(['1', '2', '4', '5', '6'])
    await nextTick()
    pointer('down', 1, 'touch')
    pointer('up', 6, 'touch')
    expect(state.selected).toEqual([])
  })
  it('轻微抖动仍走一次点选，键盘 click 不被前一次滑选吞掉', async () => {
    const { pointer, state, cards, point } = await mount()
    const [x, y] = point(0)
    pointer('down', 0, 'touch')
    pointer('up', [x + 2, y + 2], 'touch')
    cards[0]!.dispatchEvent(new MouseEvent('click', { detail: 1, bubbles: true }))
    expect(state.selected).toEqual(['0'])
    await nextTick()
    pointer('down', 1)
    pointer('up', 2)
    await nextTick()
    cards[3]!.click()
    expect(state.selected).toEqual(['0', '1', '2', '3'])
  })
  it.each(['cancel', 'resize', 'blur', 'Escape', 'visibilitychange', 'disabled', 'changed'])('%s 中断不误选、不残留预览', async reason => {
    const { fan, pointer, state } = await mount()
    state.selected = ['7']
    await nextTick()
    pointer('down', 0)
    pointer('move', 2)
    if (reason === 'cancel') pointer('cancel', 2)
    if (reason === 'resize') resize()
    if (reason === 'blur') window.dispatchEvent(new Event('blur'))
    if (reason === 'Escape') window.dispatchEvent(new KeyboardEvent('keydown', { key: reason }))
    if (reason === 'visibilitychange') document.dispatchEvent(new Event(reason))
    if (reason === 'disabled') state.disabled = true
    if (reason === 'changed') state.cards.reverse()
    await nextTick()
    pointer('up', 2)
    expect(state.selected).toEqual(['7'])
    expect(fan.querySelector('.marquee, .swept')).toBeNull()
  })
  it.each([[320, 28, 26, 2], [375, 27, 20, 2], [650, 28, 19, 1], [320, 20, 26, 2], [920, 20, 27, 1]])('宽 %i 满手 %i 张时露出可点牌角且无滚动', async (width, count, minGap, rows) => {
    const { cards, spread, point } = await mount({ width, count, minGap })
    expect(new Set(cards.map(b => b.style.top)).size).toBe(rows)
    expect(parseFloat(spread.style.width)).toBeLessThanOrEqual(width)
    cards.forEach((el, i) => {
      expect(document.elementFromPoint(...point(i))).toBe(el)
      const next = cards[i + 1], r = el.getBoundingClientRect()
      if (next && next.style.top === el.style.top) expect(next.getBoundingClientRect().left - r.left).toBeGreaterThanOrEqual(.40 * r.width)
    })
  })
  it('未启用时保留原有按索引连续选择，还贡等单选阶段不能框选', async () => {
    const { pointer, state } = await mount({ boxSelect: false })
    pointer('down', 1)
    pointer('move', 6)
    pointer('up', 6)
    expect(state.selected).toEqual(['1', '2', '3', '4', '5', '6'])
    app.unmount()
    const single = await mount({ multiple: false })
    single.pointer('down', 1)
    single.pointer('move', 6)
    single.pointer('up', 6)
    expect(single.state.selected).toEqual([])
  })
})
