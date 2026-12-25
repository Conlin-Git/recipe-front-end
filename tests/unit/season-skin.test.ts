// @vitest-environment jsdom
/** 换季换笔：每季一套，过年只在档期里穿，对局里用素的；不在档期里就不下载过年那份。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { nextTick, ref } from 'vue'

vi.hoisted(() => { Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) }) })
const at = (day: string) => { vi.useFakeTimers({ toFake: ['Date', 'setInterval'] }); vi.setSystemTime(new Date(`${day}T12:00:00`)) }
const season = () => import('../../src/design-system/season')
beforeEach(() => {
  vi.resetModules(); localStorage.clear()
  const brush = new Proxy({}, { get: () => () => brush, set: () => true })
  HTMLCanvasElement.prototype.getContext = (() => brush) as never
  let n = 0
  HTMLCanvasElement.prototype.toDataURL = () => `data:image/png;base64,${n++}`
})
afterEach(() => { vi.useRealTimers(); const root = document.documentElement; root.removeAttribute('style'); for (const k of Object.keys(root.dataset)) delete root.dataset[k] })

describe('过年的档期', () => {
  it('2027 年 2 月 4 日到 15 日，含头含尾；初一之前算除夕，之后算新年', async () => {
    const { springOf } = await import('../../src/design-system/festival')
    const on = (day: string, time = '12:00:00') => springOf(new Date(`${day}T${time}`))
    expect([on('2027-02-03', '23:59:59'), on('2027-02-04', '00:00:00'), on('2027-02-05'), on('2027-02-06'), on('2027-02-15', '23:59:59'), on('2027-02-16', '00:00:00')]).toEqual([null, 'eve', 'eve', 'newyear', 'newyear', null])
    expect([on('2026-02-16'), on('2028-02-05'), on('2026-12-25')]).toEqual([null, null, null])
  })
  it('2027 年的除夕是 2 月 5 日：浏览器自带的农历会晚一天，照写明的来', async () => {
    const { festivalOf } = await import('../../src/design-system/festival'), on = (day: string) => festivalOf(new Date(`${day}T12:00:00`))
    expect(['2027-02-04', '2027-02-05', '2027-02-06', '2027-02-07', '2027-02-12', '2027-02-13', '2027-02-16'].map(on)).toEqual([null, 'eve', 'newyear', 'newyear', 'newyear', null, null])
  })
  it('档期只写到羊年：加下一年时，先换掉羊角（MascotFigure）、春联（SpringCouplets）和拜年话（DeskMascot），再改这里', async () => {
    const { SPRING_DAYS } = await import('../../src/design-system/festival')
    expect(SPRING_DAYS.map((d) => d.first.slice(0, 4))).toEqual(['2027'])
  })
  it('跟月份时才穿；手动定了季节或关掉四季的不受影响', async () => {
    at('2027-02-05')
    const s = await season()
    expect([s.skin.value, s.feast.value, s.look.value!.name, s.festival.value]).toEqual(['eve', true, '年', 'eve'])
    s.setSeason('spring'); expect([s.skin.value, s.feast.value, s.look.value!.name]).toEqual(['spring', false, '春'])
    s.setSeason('off'); expect([s.skin.value, s.look.value, s.festival.value]).toEqual(['plain', null, null])
    s.setSeason('auto'); expect(s.skin.value).toBe('eve')
  })
  it('档期里从冬天轮一圈，回来还是过年', async () => {
    at('2027-02-10')
    const s = await season(), names = Array.from({ length: 4 }, () => { s.cycleSeason(); return s.look.value!.name })
    expect(names).toEqual(['春', '夏', '秋', '年'])
  })
  it('初八以后农历节已经过完，装扮还在，铃铛也还是鞭炮；档期一过就都收了', async () => {
    at('2027-02-15'); expect((await season()).festival.value).toBe('newyear')
    vi.resetModules(); at('2027-02-16')
    const s = await season(); expect([s.festival.value, s.skin.value]).toEqual([null, 'winter'])
  })
})

describe('用哪支笔', () => {
  it('平时跟季节；对局里换素的，过年例外；关掉四季是素的', async () => {
    at('2026-12-25')
    const s = await season()
    expect(s.skin.value).toBe('winter')
    s.atTable.value = true; expect(s.skin.value).toBe('plain')
    s.atTable.value = false; s.setSeason('autumn'); expect(s.skin.value).toBe('autumn')
    vi.resetModules(); localStorage.clear(); at('2027-02-05')
    const f = await season(); f.atTable.value = true; expect(f.skin.value).toBe('eve')
  })
  it('每套都齐全：箭头能解析、不带外链和编号，圈选画得出来，明暗各一套且画过就不再画', async () => {
    const { SKINS, ringOf, wear } = await import('../../src/design-system/skins')
    const root = document.documentElement, seen = new Set<string>()
    for (const name of Object.keys(SKINS) as Array<keyof typeof SKINS>) {
      const doc = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${SKINS[name].caret}</svg>`, 'image/svg+xml')
      expect(doc.querySelector('parsererror'), name).toBeNull()
      expect(SKINS[name].caret, name).not.toMatch(/undefined|NaN|href|url\(|\bid=/)
      for (let n = 0; n < 5; n++) for (const s of ringOf(name, 88, 34, n)) expect(s.d, name).toMatch(/^M[\d. -]+(C[\d. -]+)+$/)
      for (const dark of [false, true]) { wear(name, dark); seen.add(root.style.getPropertyValue('--pen-ctl')) }
      expect(root.dataset.skin).toBe(name)
    }
    expect(seen.size).toBe(12)
    wear('spring', false); const first = root.style.getPropertyValue('--pen-ctl'); wear('winter', false); wear('spring', false)
    expect(root.style.getPropertyValue('--pen-ctl')).toBe(first)
  })
  it('笔沿着边走一圈是接得上的：九宫格每一段的两头都在原位，没有缝', async () => {
    const { walk } = await import('../../src/design-system/pen')
    for (const [radius, long, inset] of [[13, 48, 2], [18, 96, 2.5], [22, 16, 3]] as const) {
      const dots = walk(radius, long, inset, 0.6)
      dots.forEach((p, i) => { const q = dots[(i + 1) % dots.length]!; expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeLessThan(0.9) })
    }
  })
  it('浏览器给不出画布时，组件退回自己原来的描边', async () => {
    HTMLCanvasElement.prototype.getContext = (() => null) as never
    const { tile } = await import('../../src/design-system/pen')
    expect(tile('ink', 13, '#000')).toBe('none')
  })
})

describe('挂上和收起', () => {
  const settle = async () => { for (let i = 0; i < 12; i++) { await new Promise((r) => setTimeout(r, 5)); await nextTick() } }
  it('过年：挂签、灯笼、窗花写进变量；换到别的季节就收干净，换回来又挂上', async () => {
    at('2027-02-05')
    const s = await season(), root = document.documentElement, hung = () => ['--feast-pennant', '--feast-lantern', '--feast-tex-tr', '--feast-corner'].map((k) => !!root.style.getPropertyValue(k))
    s.installSeason(ref('light')); await settle()
    expect([root.dataset.skin, root.dataset.feast]).toEqual([undefined, undefined]) // 外壳没叫之前什么都不下载
    await s.warmSeason(); await settle()
    expect([root.dataset.skin, root.dataset.feast, hung()]).toEqual(['eve', '', [true, true, true, true]])
    s.setSeason('summer'); await settle()
    expect([root.dataset.skin, root.dataset.feast, hung()]).toEqual(['summer', undefined, [false, false, false, false]])
    s.setSeason('auto'); await settle()
    expect([root.dataset.skin, root.dataset.feast]).toEqual(['eve', ''])
  })
  it('不在档期里：不挂摆设', async () => {
    at('2026-12-25')
    const s = await season(), root = document.documentElement
    s.installSeason(ref('dark')); await s.warmSeason(); await settle()
    expect([root.dataset.skin, root.dataset.feast, root.style.getPropertyValue('--feast-lantern')]).toEqual(['winter', undefined, ''])
  })
  it('过年的桌布花样尺寸和四季的一样', async () => {
    const { SPRING_MOTIF, ROWS } = await import('../../src/design-system/seasonCloth')
    expect([SPRING_MOTIF.edge.length, SPRING_MOTIF.corner.length]).toEqual([ROWS, ROWS])
    expect([...new Set(SPRING_MOTIF.edge.map((r) => r.length)), ...new Set(SPRING_MOTIF.corner.map((r) => r.length))]).toEqual([ROWS * 2, ROWS])
  })
})

describe('季节描边', () => {
  it('每季、过年和关掉四季时，描边各是各的颜色；默认值写在后面会把它们全盖掉', () => {
    const css = readFileSync('src/style.css', 'utf8'), root = document.documentElement, sheet = document.head.appendChild(document.createElement('style'))
    // 只取写了描边颜色的那几条，先后顺序照原样
    sheet.textContent = [...css.matchAll(/^[^\n{}]*\{[^{}]*--season-border:[^{}]*\}/gm)].map(([rule]) => rule.replaceAll('var(--border)', 'plain')).join('\n')
    const look = (data: Record<string, string>) => { for (const k of Object.keys(root.dataset)) delete root.dataset[k]; Object.assign(root.dataset, data); const s = getComputedStyle(root); return [s.getPropertyValue('--season-border'), s.getPropertyValue('--season-line')] }
    const all = [{}, { season: 'spring' }, { season: 'summer' }, { season: 'autumn' }, { season: 'winter' }, { season: 'winter', feast: '' }, { season: 'winter', feast: '', theme: 'dark' }].map((d) => look(d as Record<string, string>))
    expect(all[0]!.map((v) => v.trim())).toEqual(['plain', 'plain'])
    expect(new Set(all.map(String)).size).toBe(all.length)
    sheet.remove()
  })
})
