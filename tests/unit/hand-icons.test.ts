// @vitest-environment jsdom
/** 手绘图标：每个名字都有图、图里没有外链和系统表情，用图标的地方名字都对得上。 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createApp, h, nextTick, ref, type App } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
let app: App | undefined
beforeEach(() => { vi.resetModules(); localStorage.clear() })
afterEach(() => { app?.unmount(); app = undefined; document.body.innerHTML = '' })
function mount(render: () => ReturnType<typeof h>) {
  const host = document.body.appendChild(document.createElement('div'))
  app = createApp({ render })
  app.mount(host)
  return host
}
const load = async () => { const { ICONS } = await import('../../src/components/ui/handIcons'); const first = Object.keys(ICONS); await import('../../src/components/ui/handIconsMore'); return { ICONS: ICONS as Record<string, string>, first } }

describe('图形数据', () => {
  it('每个名字都有能解析的图，不引用外部文件，不带脚本、编号和系统表情', async () => {
    const { ICONS } = await load()
    expect(Object.keys(ICONS).length).toBeGreaterThan(45)
    for (const [name, art] of Object.entries(ICONS)) {
      const doc = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${art}</svg>`, 'image/svg+xml')
      expect(doc.querySelector('parsererror'), name).toBeNull()
      expect(doc.documentElement.children.length, name).toBeGreaterThan(0)
      expect([...doc.querySelectorAll('*')].map((el) => el.tagName).filter((t) => !['svg', 'g', 'path', 'rect', 'circle', 'ellipse'].includes(t)), name).toEqual([])
      // 同一个图标一屏会出现好几次，写了编号就会重
      expect(art, name).not.toMatch(/href|url\(|https?:|data:|\bon\w+=|\bid=/i)
      expect(art, name).not.toMatch(/\p{Extended_Pictographic}/u)
      expect(art, name).not.toMatch(/NaN|undefined|#(4f46e5|6366f1|06b6d4|000|000000|fff|ffffff)\b/i)
    }
    expect(new Set(Object.values(ICONS)).size).toBe(Object.keys(ICONS).length)
  })
  it('四大空间和四季的图标在首屏那一份里，天气和摆件的也都画了', async () => {
    const { ICONS, first } = await load()
    const { SPACES } = await import('../../src/components/shell/spaces'), { SEASON_META } = await import('../../src/design-system/season'), { ORNAMENTS, SKIES } = await import('../../src/components/desk/deskLife')
    for (const { icon } of [...SPACES, ...Object.values(SEASON_META)]) expect(first).toContain(icon)
    for (const { icon } of [...Object.values(SKIES), ...Object.values(ORNAMENTS)]) expect(ICONS[icon], icon).toBeTruthy()
  })
})

describe('图标组件', () => {
  it('只作装饰：读屏跳过，不占焦点；大小由 size 定', async () => {
    const { default: HandIcon } = await import('../../src/components/ui/HandIcon.vue')
    const svg = mount(() => h('div', [h(HandIcon, { name: 'bell' }), h(HandIcon, { name: 'sun', size: 16 })])).querySelectorAll('svg')
    expect([...svg].map((s) => [s.getAttribute('aria-hidden'), s.getAttribute('width'), s.getAttribute('height'), s.querySelectorAll('path').length > 0])).toEqual([['true', '20', '20', true], ['true', '16', '16', true]])
  })
  it('深色下垫底的那层和正面是同一张图：只剩米色，每条线都比正面粗一圈', async () => {
    await load()
    const { default: HandIcon } = await import('../../src/components/ui/HandIcon.vue')
    const [under, art] = mount(() => h(HandIcon, { name: 'pan' })).querySelector('svg')!.children as unknown as [Element, Element]
    const width = (el: Element) => Number(el.closest('[stroke-width]')!.getAttribute('stroke-width'))
    const pairs = [...art.querySelectorAll('*')].map((el, i) => [el, under.querySelectorAll('*')[i]!] as const)
    expect(pairs.length).toBeGreaterThan(2)
    for (const [front, back] of pairs) {
      expect([back.getAttribute('d'), back.getAttribute('fill'), back.getAttribute('stroke')]).toEqual([front.getAttribute('d'), front.getAttribute('fill') && '#e9dfcb', null])
      expect(width(back) - width(front)).toBeCloseTo(2.4)
    }
  })
  it('页面忘了引首屏以外的图形时自己补下载，下载前位置先占着', async () => {
    const { default: HandIcon } = await import('../../src/components/ui/HandIcon.vue')
    const svg = mount(() => h(HandIcon, { name: 'trophy', size: 18 })).querySelector('svg')!
    expect([svg.querySelector('path'), svg.getAttribute('width')]).toEqual([null, '18'])
    await vi.waitFor(() => expect(svg.querySelector('path')).not.toBeNull())
  })
  it('弹窗标题前的图标不进标题的文字；不给就没有', async () => {
    const { default: BaseDialog } = await import('../../src/components/common/BaseDialog.vue')
    const icon = ref<'dice' | undefined>('dice')
    mount(() => h(BaseDialog, { open: true, title: '桌面小决定', icon: icon.value }))
    const title = document.querySelector('[role="dialog"] h2')!
    expect([title.textContent, title.querySelector('svg')?.dataset.icon]).toEqual(['桌面小决定', 'dice'])
    icon.value = undefined
    await nextTick()
    expect(title.querySelector('svg')).toBeNull()
  })
})

it('全站弹窗标题不再拿系统表情当图标', () => {
  const files = readdirSync('src', { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.name.endsWith('.vue')).map((f) => join(f.parentPath, f.name))
  const bad = files.filter((f) => [...readFileSync(f, 'utf8').matchAll(/<BaseDialog[^>]*?\btitle="([^"]*)"/g)].some(([, title]) => /\p{Emoji_Presentation}|\ufe0f/u.test(title!)))
  expect(bad).toEqual([])
})
