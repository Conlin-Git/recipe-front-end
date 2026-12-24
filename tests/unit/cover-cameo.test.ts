// @vitest-environment jsdom
/** 封面里客串的方糖：八张重画的封面本身合不合格、位置标得准不准、开局页上怎么找、记在本机的数据坏了怎么办。 */
import { readFileSync } from 'node:fs'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, type App } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'

const m = vi.hoisted(() => ({ play: vi.fn(), earn: vi.fn(), images: {} as Record<string, string> }))
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: m.play, vibrate: () => {} }))
vi.mock('../../src/composables/useAchievements', async (load) => ({ ...(await load<object>()), earn: m.earn }))
vi.mock('../../src/api/rooms', async (load) => ({ ...(await load<object>()), getLeaderboard: async () => { throw new Error('不连后端') } }))
vi.mock('../../src/utils/gameAssets', () => ({ assetUrl: (path: string) => m.images[path] }))

import GameSetup from '../../src/components/games/GameSetup.vue'
import { CAMEOS, cameoOf, COVER_H, COVER_W, hits, HUNT, placeOf, readSpotted, spot } from '../../src/components/games/covers/cameo'
import { gameById } from '../../src/games/catalog'
import { loadGame } from '../../src/games/core/registry'

const KEY = 'fz_cameo'
const raw = (id: string) => readFileSync(`src/components/games/covers/${id}.svg`, 'utf8')
const parse = (id: string) => new DOMParser().parseFromString(raw(id), 'image/svg+xml')

describe('重画的八张封面', () => {
  const ids = Object.keys(CAMEOS)
  it('正好是约定的八张', () => { expect(ids.sort()).toEqual(['avalon', 'beat', 'catan', 'duel', 'jump', 'nes', 'splendor', 'wingspan']) })
  it.each(ids)('%s 能解析，不超过 7KB，画布和其他封面一样', (id) => {
    const doc = parse(id)
    expect(doc.querySelector('parsererror')).toBeNull()
    expect(doc.documentElement.getAttribute('viewBox')).toBe(`0 0 ${COVER_W} ${COVER_H}`)
    expect(Buffer.byteLength(raw(id))).toBeLessThanOrEqual(7 * 1024)
  })
  it.each(ids)('%s 没有样式、脚本、外链和 Emoji，引用的都是自己画的零件', (id) => {
    const text = raw(id).replace('xmlns="http://www.w3.org/2000/svg"', ''), doc = parse(id)
    expect(text).not.toMatch(/<(style|script|image|foreignObject|a)\b|https?:|data:|\son\w+=/i)
    expect(text).not.toMatch(/(?![0-9#*])\p{Emoji}/u)
    expect(text).not.toMatch(/\.\d{3}/)
    const refs = [...text.matchAll(/(?:href="|url\()#?([^")]+)/g)].map((x) => x[1]!)
    expect(refs.length).toBeGreaterThan(0)
    for (const ref of refs) expect(doc.getElementById(ref), ref).not.toBeNull()
  })
  it.each(ids)('%s 的方糖就在标的位置上，也没有画到会被裁掉的边上', (id) => {
    // 脸是半径 10 的圆；小霸王那只是 11×10 的像素格子
    const face = parse(id).querySelector('circle[r="10"][fill="#fff3e0"], g[shape-rendering] > path[fill="#fff3e0"]')!
    let [x, y] = face.tagName === 'circle' ? [0, 0] : [5.5, 5]
    for (let el = face.parentElement; el; el = el.parentElement) {
      const steps = [...(el.getAttribute('transform') ?? '').matchAll(/(\w+)\(([^)]*)\)/g)].reverse()
      for (const [, kind, args] of steps) {
        const [a, b] = args!.split(/[ ,]+/).map(Number) as [number, number]
        if (kind === 'translate') { x += a; y += b } else if (kind === 'scale') { x *= a; y *= a } else { const t = (a * Math.PI) / 180;[x, y] = [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)] }
      }
    }
    const { x: cx, y: cy, r } = cameoOf(id)!
    expect(Math.hypot(x - cx * COVER_W, y - cy * COVER_H)).toBeLessThan(r * COVER_W / 2)
    for (const v of [cx, cy]) { expect(v).toBeGreaterThan(.075); expect(v).toBeLessThan(.925) }
  })
})

describe('点中没有', () => {
  const box = { left: 100, top: 50, width: 330, height: 206.25 }
  it('封面左右会被裁掉一点，位置照着裁过的算', () => {
    const p = placeOf(cameoOf('catan')!, box), k = box.height / COVER_H
    expect(p.x).toBeCloseTo(100 + 165 + (188 - 110) * k, 3)
    expect(p.y).toBeCloseTo(50 + 98 * k, 3)
  })
  it.each(Object.keys(CAMEOS))('%s：点在脸上算，点偏了不算；手机上的小封面也有 40px 宽', (id) => {
    for (const b of [box, { left: 0, top: 0, width: 190, height: 118.75 }]) {
      const p = placeOf(cameoOf(id)!, b)
      expect(p.r).toBeGreaterThanOrEqual(20)
      expect(hits(cameoOf(id)!, b, p.x, p.y)).toBe(true)
      expect(hits(cameoOf(id)!, b, p.x - p.r + 1, p.y)).toBe(true)
      expect(hits(cameoOf(id)!, b, p.x - p.r - 1, p.y)).toBe(false)
      expect(hits(cameoOf(id)!, b, p.x, p.y + p.r + 1)).toBe(false)
    }
  })
  it('没有方糖的封面，和对象自带的名字，都查不到', () => { for (const id of ['azul', 'toString', '__proto__', '']) expect(cameoOf(id)).toBeNull() })
})

describe('记在这台设备上', () => {
  beforeEach(() => localStorage.clear())
  it('只数有开局页的：节拍器点开直接就用，那只不算进来', async () => {
    expect(HUNT).not.toContain('beat')
    expect([...HUNT, 'beat'].sort()).toEqual(Object.keys(CAMEOS).sort())
    for (const id of HUNT) await expect(loadGame(gameById(id)!.id)).resolves.toBeTruthy()
  })
  it.each(['{坏的', 'null', '{"catan":true}', '"catan"', '7', '[1,null,{},"没有这款","beat"]'])('存的内容是 %s 时当作一只都没找到，还能接着找', (text) => {
    localStorage.setItem(KEY, text)
    expect(readSpotted()).toEqual([])
    expect(spot('catan')).toBe(false)
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(['catan'])
  })
  it('重复的只算一只；集齐的那一下只有一次', () => {
    localStorage.setItem(KEY, JSON.stringify(['nes', 'nes', 'nes', 'nes', 'nes', 'nes', 'nes', 'nes']))
    expect(readSpotted()).toEqual(['nes'])
    const last = HUNT.filter((id) => id !== 'nes').map((id) => spot(id))
    expect(last.filter(Boolean)).toHaveLength(1)
    expect(last.at(-1)).toBe(true)
    for (const id of HUNT) expect(spot(id)).toBe(false)
  })
  it('写不进去时不报错，也不谎称集齐了', () => {
    localStorage.setItem(KEY, JSON.stringify(HUNT.slice(1)))
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('满了') })
    expect(spot(HUNT[0]!)).toBe(false)
    full.mockRestore()
  })
})

describe('开局页', () => {
  let app: App | null = null
  const lid = () => document.querySelector<HTMLElement>('.lid')!
  const button = () => lid().querySelector('button')
  const popped = () => [...document.querySelectorAll('.comic-pop')].map((e) => e.textContent)
  async function open(id: string) {
    app?.unmount(); document.body.replaceChildren()
    const pinia = createPinia(); setActivePinia(pinia)
    const meta = gameById(id)!, module = await loadGame(meta.id)
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => h(GameSetup, { meta, module, creating: false }) } }] })
    await router.push('/')
    app = createApp({ render: () => h(RouterView) })
    app.use(pinia).use(router).mount(document.body.appendChild(document.createElement('div')))
    await nextTick()
    lid().getBoundingClientRect = () => ({ left: 20, top: 60, width: 330, height: 206.25, right: 350, bottom: 266.25, x: 20, y: 60, toJSON() {} })
  }
  async function press(id: string, dx = 0) {
    const p = placeOf(cameoOf(id)!, lid().getBoundingClientRect())
    lid().querySelector('img')!.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: p.x + dx, clientY: p.y }))
    await nextTick()
  }
  beforeEach(() => { localStorage.clear(); m.play.mockClear(); m.earn.mockClear(); m.images = {} })
  afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren() })

  it('点中方糖：冒一句、叫一声、盖上章；点偏了什么都没有', async () => {
    await open('catan')
    await press('catan', -60)
    expect([popped(), m.play.mock.calls, localStorage.getItem(KEY), document.querySelector('.seen')]).toEqual([[], [], null, null])
    await press('catan', 6)
    expect(popped()).toEqual(['被你找到啦✨'])
    expect(m.play.mock.calls).toEqual([['meow']])
    expect(readSpotted()).toEqual(['catan'])
    expect(document.querySelector('.seen')?.textContent).toBe('已找到')
    // 下次打开章已经在了，不再重盖一遍
    await open('catan')
    expect(document.querySelector('.seen')?.classList.contains('fresh')).toBe(false)
  })
  it('键盘和读屏用按钮完成，一次只算一下', async () => {
    await open('nes')
    expect(button()?.textContent).toContain('找出封面里藏着的方糖')
    button()!.click()
    await nextTick()
    expect(m.play).toHaveBeenCalledTimes(1)
    expect(readSpotted()).toEqual(['nes'])
    expect(button()?.textContent).toContain('已经找到了')
  })
  it('没有方糖的封面：没有按钮，点哪儿都没反应', async () => {
    await open('azul')
    expect(button()).toBeNull()
    for (const x of [30, 180, 300]) lid().querySelector('img')!.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: 160 }))
    expect([popped(), m.play.mock.calls.length, localStorage.getItem(KEY)]).toEqual([[], 0, null])
  })
  it('封面换成了插画：里面没有方糖，按钮和可点的地方一起收走', async () => {
    m.images = { 'covers/catan': '/game-assets/covers/catan.webp' }
    await open('catan')
    expect(button()).toBeNull()
    await press('catan')
    expect(localStorage.getItem(KEY)).toBeNull()
  })
  it('全找到时发一次徽章；再点一遍不重发', async () => {
    for (const id of HUNT) { expect(m.earn).not.toHaveBeenCalled(); await open(id); await press(id) }
    expect(m.earn.mock.calls).toEqual([['hide_seek']])
    await press(HUNT.at(-1)!)
    await open(HUNT[0]!); await press(HUNT[0]!)
    expect(m.earn).toHaveBeenCalledTimes(1)
  })
})
