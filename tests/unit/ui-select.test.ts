// @vitest-environment jsdom
/** 下拉：点和键盘都能选、点外面只收自己、和原生一样冒泡 input；全站不再有原生下拉。 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, KeepAlive, nextTick, ref, type App } from 'vue'

const media = vi.hoisted(() => ({ calm: false }))
vi.hoisted(() => { Object.assign(globalThis, { matchMedia: (q: string) => ({ matches: media.calm && q.includes('reduce'), addEventListener() {}, removeEventListener() {} }) }) })
vi.mock('../../src/design-system/sound', () => ({ play: vi.fn(), vibrate: () => {} }))
const { default: UiSelect } = await import('../../src/components/ui/UiSelect.vue')
const { default: BaseDialog } = await import('../../src/components/common/BaseDialog.vue')
const { layers } = await import('../../src/design-system/rest')

const three = [{ value: 10, label: '10 手' }, { value: 20, label: '20 手' }, { value: 0, label: '只剩一人' }]
let app: App | null = null
const value = ref<string | number>(0), closed = vi.fn(), touched = vi.fn()
const flush = async () => { for (let i = 0; i < 6; i++) await nextTick() }
const box = () => document.querySelector<HTMLButtonElement>('[role="combobox"]')!
const rows = () => [...document.querySelectorAll<HTMLElement>('.slip-layer:not(.slip-leave-active) [role="option"]')]
const key = async (name: string) => { box().dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })); await flush() }
function open(options: Array<{ value: string | number; label: string }> = three, props: Record<string, unknown> = {}, inDialog = false) {
  const select = () => h(UiSelect as never, { modelValue: value.value, 'onUpdate:modelValue': (v: number) => { value.value = v }, label: '打几手', options, ...props })
  app = createApp(defineComponent({ render: () => (inDialog ? h(BaseDialog, { open: true, title: '房规', onClose: closed }, { default: select }) : h('div', { onInputCapture: touched }, [select()])) }))
  app.mount(document.body.appendChild(document.createElement('div')))
}
beforeEach(() => { vi.useFakeTimers(); value.value = 0; media.calm = false; closed.mockClear(); touched.mockClear(); Element.prototype.scrollIntoView = () => {} })
afterEach(() => { app?.unmount(); app = null; vi.useRealTimers(); document.body.replaceChildren() })

describe('下拉', () => {
  it('点开、挑一项：值当场就变，圈画完才收起，焦点留在按钮上', async () => {
    open()
    expect(box().querySelector('b')!.textContent).toBe('只剩一人')
    box().click(); await flush()
    expect(rows().map((r) => r.getAttribute('aria-selected'))).toEqual(['false', 'false', 'true'])
    rows()[1]!.click(); await flush()
    expect([value.value, box().querySelector('b')!.textContent, box().getAttribute('aria-expanded')]).toEqual([20, '20 手', 'true'])
    expect(document.querySelectorAll('.loop')).toHaveLength(1)
    vi.advanceTimersByTime(420); await flush()
    expect([box().getAttribute('aria-expanded'), document.activeElement === box(), touched.mock.calls.length]).toEqual(['false', true, 1])
  })
  it('圈到一半改主意，以最后点的为准；再点当前这项就只是收起', async () => {
    open()
    box().click(); await flush()
    rows()[0]!.click(); await flush(); vi.advanceTimersByTime(200)
    rows()[1]!.click(); await flush(); vi.advanceTimersByTime(300); await flush()
    expect([value.value, box().getAttribute('aria-expanded')]).toEqual([20, 'true'])
    vi.advanceTimersByTime(120); await flush()
    expect(box().getAttribute('aria-expanded')).toBe('false')
    box().click(); await flush(); rows()[1]!.click(); await flush()
    expect([value.value, box().getAttribute('aria-expanded'), touched.mock.calls.length]).toEqual([20, 'false', 2])
  })
  it('键盘：上下首尾相接，Home、End、敲字直达，回车选中，Esc 不改值', async () => {
    open()
    const at = () => box().getAttribute('aria-activedescendant')?.split('-').at(-1)
    await key('ArrowDown'); expect(at()).toBe('2')
    await key('ArrowDown'); expect(at()).toBe('0')
    await key('End'); await key('ArrowUp'); expect(at()).toBe('1')
    await key('1'); expect(at()).toBe('0')
    await key('Enter'); expect(value.value).toBe(10)
    vi.advanceTimersByTime(420); await flush()
    await key('ArrowDown'); await key('End'); await key('Escape')
    expect([value.value, box().getAttribute('aria-expanded')]).toEqual([10, 'false'])
  })
  it('在弹窗里：点外面、按 Esc、按返回都只收纸条，弹窗留着', async () => {
    open(three, {}, true)
    await flush()
    const shut = [() => document.querySelector<HTMLElement>('.slip-layer:not(.slip-leave-active)')!.click(), () => void key('Escape'), () => layers.at(-1)!()!()]
    for (const run of shut) {
      box().click(); await flush()
      expect(layers).toHaveLength(2)
      run(); await flush()
      expect([box().getAttribute('aria-expanded'), layers.length, closed.mock.calls.length]).toEqual(['false', 1, 0])
    }
  })
  it('点纸条外面时焦点不挪走，弹窗的 Esc 和 Tab 才一直管用；纸条挂在弹窗里，读屏够得着', async () => {
    open(three, {}, true)
    await flush(); box().click(); await flush()
    const layer = document.querySelector<HTMLElement>('.slip-layer')!, down = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    layer.dispatchEvent(down)
    expect([down.defaultPrevented, !!layer.closest('[role="dialog"]')]).toEqual([true, true])
  })
  it('留在内存里的页面被切走时，纸条跟着收，不会盖在下一页上', async () => {
    const on = ref(true), page = defineComponent({ name: 'Kept', render: () => h(UiSelect as never, { modelValue: 0, label: '打几手', options: three }) }), other = defineComponent({ name: 'Other', render: () => h('p', '下一页') })
    app = createApp(defineComponent({ render: () => h(KeepAlive, null, { default: () => h(on.value ? page : other) }) }))
    app.mount(document.body.appendChild(document.createElement('div')))
    box().click(); await flush()
    expect([rows().length, layers.length]).toEqual([3, 1])
    on.value = false; await flush()
    expect([rows().length, layers.length]).toEqual([0, 0])
  })
  it('父组件晚一拍才给新值：圈的是刚点的那个；挑好以后底下的东西就能点了', async () => {
    app = createApp(defineComponent({ render: () => h(UiSelect as never, { modelValue: 0, label: '打几手', options: three }) }))
    app.mount(document.body.appendChild(document.createElement('div')))
    box().click(); await flush()
    expect(document.querySelector('.slip-layer')!.classList.contains('chosen')).toBe(false)
    rows()[0]!.click(); await flush()
    expect([rows().findIndex((r) => r.querySelector('.loop')), document.querySelector('.slip-layer')!.classList.contains('chosen')]).toEqual([0, true])
  })
  it('按 ⌘K 这类快捷键时先收起来', async () => {
    open()
    box().click(); await flush()
    box().dispatchEvent(new KeyboardEvent('keydown', { key: 'Meta', metaKey: true, bubbles: true })); await flush()
    expect(rows()).toHaveLength(3)
    box().dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true })); await flush()
    expect(rows()).toHaveLength(0)
  })
  it('选项多了铺成格子，左右键也能走，走到边就停；字长的还是一行一个', async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ value: `p${i}`, label: '北京天津河北山西辽宁吉林上海江苏浙江安徽福建江西'.slice(i * 2, i * 2 + 2) }))
    value.value = 'p0'
    open(many)
    box().click(); await flush()
    expect(document.querySelector<HTMLElement>('.slip')!.style.getPropertyValue('--cols')).toBe('4')
    await key('ArrowLeft'); await key('ArrowDown'); await key('ArrowRight'); await key('Enter')
    expect(value.value).toBe('p5')
    app!.unmount(); document.body.replaceChildren()
    open(many.map((o) => ({ ...o, label: `${o.label}省教育考试院提前批` })))
    box().click(); await flush()
    expect(document.querySelector<HTMLElement>('.slip')!.style.getPropertyValue('--cols')).toBe('1')
  })
  it('禁用时点不开；减弱动效时选完立刻收', async () => {
    open(three, { disabled: true })
    box().click(); await key('ArrowDown')
    expect(rows()).toHaveLength(0)
    app!.unmount(); document.body.replaceChildren()
    media.calm = true
    open()
    box().click(); await flush(); rows()[0]!.click(); await flush()
    expect([value.value, box().getAttribute('aria-expanded')]).toEqual([10, 'false'])
  })
})

describe('写法', () => {
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : /\.(vue|css)$/.test(f.name) ? [join(dir, f.name)] : []))
  it('全站不再用原生下拉', () => { expect(files('src').filter((f) => /<select\b/.test(readFileSync(f, 'utf8')))).toEqual([]) })
  it('不写 border-image: none：正式构建会把它压成空值，等于没写', () => { expect(files('src').filter((f) => /border-image:\s*none/.test(readFileSync(f, 'utf8')))).toEqual([]) })
})
