// @vitest-environment jsdom
/** 输入框顶边的四季小景：每季两件都点得响；动画放完就把类名摘掉；类名不撞 Tailwind 的工具类。 */
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, type App } from 'vue'

vi.hoisted(() => { Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) }) })
const play = vi.hoisted(() => vi.fn())
vi.mock('../../src/design-system/sound', () => ({ play, vibrate: () => {} }))
// 这里测的是平时换季；过年那几天换不了季，另有用例。不然到了那几天跑测试会挂
vi.mock('../../src/design-system/festival', async (load) => ({ ...(await load<object>()), springOf: () => null }))
vi.mock('../../src/composables/useAchievements', () => ({ trackAct: () => {} }))

let app: App | null = null
const flush = async () => { for (let i = 0; i < 8; i++) { await Promise.resolve(); await nextTick() } }
async function open(season: 'spring' | 'summer' | 'autumn' | 'winter') {
  const { setSeason } = await import('../../src/design-system/season')
  const Cap = (await import('../../src/components/season/SeasonInputCap.vue')).default
  setSeason(season)
  app = createApp(defineComponent({ render: () => h(Cap, null, { default: () => h('input') }) }))
  app.mount(document.body.appendChild(document.createElement('div')))
  await flush()
}
const props = () => [...document.querySelectorAll<HTMLElement>('.prop')]
beforeEach(() => { vi.useFakeTimers(); play.mockClear(); HTMLCanvasElement.prototype.getContext = (() => null) as never })
afterEach(() => { app?.unmount(); app = null; vi.useRealTimers(); document.body.replaceChildren(); localStorage.clear() })

describe('四季小景', () => {
  it.each([['winter', '温泉', '雪人'], ['spring', '绣眼鸟', '春笋'], ['summer', '太阳伞', '风铃'], ['autumn', '刺猬', '南瓜']] as const)('%s：%s和%s，点了有声有动静，放完就复原', async (season, left, right) => {
    await open(season)
    expect(props().map((p) => p.getAttribute('aria-label'))).toEqual([expect.stringContaining(left), expect.stringContaining(right)])
    for (const p of props()) {
      const still = p.className
      p.click()
      await flush()
      expect(p.className).not.toBe(still)
      await vi.advanceTimersByTimeAsync(1600)
      await flush()
      expect(p.className).toBe(still) // 不摘掉的话，风铃点过一次就再也不摇了
    }
    expect([play.mock.calls.length, document.querySelectorAll('.prop').length]).toEqual([2, 2])
  })
  it('连点同一件：每一下都先摘掉再挂上，中间量过一次，动画才会从头放', async () => {
    await open('summer')
    const beach = props()[0]!, seen: string[] = []
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { if (this.classList.contains('cap-wrap')) seen.push(beach.className); return 300 })
    beach.click(); await flush()
    beach.click(); await flush()
    expect(seen).toEqual(['prop beach', 'prop beach'])
    expect(beach.className).toBe('prop beach peek')
    vi.restoreAllMocks()
  })
  it('点按后挂上的类名不和 Tailwind 撞名：ring 会凭空多描一圈方框', () => {
    const source = readFileSync('src/components/season/SeasonInputCap.vue', 'utf8')
    const names = [...source.matchAll(/:class="\{ ([\w-]+): nudged/g)].map((m) => m[1])
    expect(names).toHaveLength(9)
    for (const clash of ['ring', 'hidden', 'block', 'flex', 'grid', 'outline', 'shadow', 'blur', 'filter', 'transition']) expect(names).not.toContain(clash)
  })
})
