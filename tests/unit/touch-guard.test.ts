// @vitest-environment jsdom
/** 连点两下不放大，也不能漏掉或多出点击。jsdom 没有浏览器自带的「点按 → click」，由 tap 按真实规则补上。 */
import { beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { installTouchGuard } from '../../src/design-system/touchGuard'

let now = 1000
beforeAll(() => { vi.stubGlobal('matchMedia', () => ({ matches: true })); installTouchGuard() })
beforeEach(() => { now += 5000; document.body.innerHTML = '' })

function touch(type: string, target: Element, x: number, y: number, left = 0) {
  const e = new Event(type, { bubbles: true, cancelable: true })
  const point = { clientX: x, clientY: y }
  Object.defineProperties(e, { touches: { value: type === 'touchend' ? Array(left).fill(point) : [point] }, changedTouches: { value: [point] }, timeStamp: { value: now } })
  target.dispatchEvent(e)
  return e
}
/** 手指点一下；没被拦下、没有移动时浏览器会派发 click（禁用的按钮除外）。返回这一下有没有被拦 */
function tap(target: Element, { x = 50, y = 50, dx = 0, gap = 120 } = {}) {
  now += gap
  touch('touchstart', target, x, y)
  now += 40
  const e = touch('touchend', target, x + dx, y)
  if (!e.defaultPrevented && !dx && !target.closest(':disabled')) target.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  return e.defaultPrevented
}
function mount(html: string, selector: string) {
  document.body.innerHTML = html
  const el = document.querySelector(selector)!, clicks = vi.fn()
  document.body.firstElementChild!.addEventListener('click', clicks)
  return { el, clicks }
}

it('连点五次按钮：从第二次起都拦下默认行为，点击一次不少一次不多', () => {
  const { el, clicks } = mount('<button><i>+</i></button>', 'i')
  expect([1, 2, 3, 4, 5].map(() => tap(el))).toEqual([false, true, true, true, true])
  expect(clicks).toHaveBeenCalledTimes(5)
})
it('不是按钮的棋盘格子连点也不漏，坐标照样带上', () => {
  const { el, clicks } = mount('<svg><rect /></svg>', 'rect')
  tap(el); tap(el, { x: 55 })
  expect(clicks).toHaveBeenCalledTimes(2)
  expect(clicks.mock.lastCall![0].clientX).toBe(55)
})
it('点完就变灰的按钮：第二下只拦不补', () => {
  const { el, clicks } = mount('<div><button>出牌</button></div>', 'button')
  tap(el); (el as HTMLButtonElement).disabled = true
  expect(tap(el)).toBe(true)
  expect(clicks).toHaveBeenCalledTimes(1)
})
it('快速滑动两次不会变成误触', () => {
  const { el, clicks } = mount('<button>卡片</button>', 'button')
  tap(el, { dx: 60 }); tap(el, { dx: 60 }); tap(el)
  expect(clicks).toHaveBeenCalledTimes(1)
})
it('间隔久、离得远、输入框和可缩放的棋盘都不拦', () => {
  const { el } = mount('<button>A</button>', 'button')
  tap(el); expect(tap(el, { gap: 400 })).toBe(false)
  now += 1000; tap(el); expect(tap(el, { x: 120 })).toBe(false)
  for (const [html, at] of [['<div><input></div>', 'input'], ['<div class="pz"><b>格</b></div>', 'b']] as const) { now += 1000; const { el } = mount(html, at); tap(el); expect(tap(el)).toBe(false) }
})
it('双指缩放手势只在可缩放的棋盘里放行', () => {
  document.body.innerHTML = '<p>文字</p><div class="pz"><b>格</b></div>'
  const pinch = (s: string) => { const e = new Event('gesturestart', { bubbles: true, cancelable: true }); document.querySelector(s)!.dispatchEvent(e); return e.defaultPrevented }
  expect([pinch('p'), pinch('b')]).toEqual([true, false])
})
