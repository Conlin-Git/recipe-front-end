// @vitest-environment jsdom
/** 共享桌游底座：同步暗选、拼块、扑克与手牌、竞价条。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive, ref, type App, type Component } from 'vue'
import BidBar from '../../src/games/shared/BidBar.vue'
import CardFan from '../../src/games/shared/CardFan.vue'
import { cardName, deck, faceOf, isRed, pointOf } from '../../src/games/shared/cards'
import { usePlacing } from '../../src/games/shared/placing'
import { fits, fullSquare, moveTo, normalize, orient, placements, poses, regions, sizeOf, type Shape } from '../../src/games/shared/polyomino'
import { openPicks, pickProblem, revealed, seal, submit, waiting } from '../../src/games/shared/simultaneous'

let app: App | null = null
beforeEach(() => { vi.stubGlobal('matchMedia', () => ({ matches: true })); vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} }) })
afterEach(() => { app?.unmount(); app = null; document.body.innerHTML = ''; vi.unstubAllGlobals() })
function mount(component: Component, props: object) {
  const host = document.body.appendChild(document.createElement('div'))
  app = createApp({ render: () => h(component, props) })
  app.mount(host)
  return host
}

describe('同步暗选', () => {
  it('全员选好才揭晓；别人只看得到「选好了」，看不到内容', () => {
    let p = openPicks<number>(4, [0, 1, 3])
    expect(waiting(p)).toEqual([0, 1, 3])
    expect(pickProblem(p, 2)).toBe('这一轮你不用选')
    p = submit(p, 1, 42)
    expect(pickProblem(p, 1)).toContain('已经选好')
    expect(waiting(p)).toEqual([0, 3])
    for (const seat of [0, 2, 3, null]) expect(JSON.stringify(seal(p, seat))).not.toContain('42')
    expect(seal(p, 0).done[1]).toBe(true)
    expect(seal(p, 1).value[1]).toBe(42)
    p = submit(submit(p, 0, 7), 3, 9)
    expect(revealed(p)).toBe(true)
    expect(p.value).toEqual([7, 42, null, 9])
    expect(JSON.parse(JSON.stringify(p))).toEqual(p)
  })
  it('不改入参', () => {
    const p = Object.freeze({ ...openPicks<string>(2), done: Object.freeze([false, false]) as boolean[], value: Object.freeze([null, null]) as null[] })
    expect(submit(p, 0, 'a').value).toEqual(['a', null])
    expect(p.value).toEqual([null, null])
  })
})

describe('拼块', () => {
  const L: Shape = [[0, 0], [1, 0], [2, 0], [2, 1]], S: Shape = [[0, 1], [0, 2], [1, 0], [1, 1]], O: Shape = [[0, 0], [0, 1], [1, 0], [1, 1]], I: Shape = [[0, 0], [0, 1], [0, 2], [0, 3]]
  it('旋转四次复原，镜像两次复原，格子顺序保持对应', () => {
    expect(orient(L, { turn: 4, flipped: false })).toEqual(L)
    expect(normalize(orient(orient(L, { turn: 0, flipped: true }), { turn: 0, flipped: true }))).toEqual(normalize(L))
    // 横放的多米诺顺时针转 90°：左格到上面、右格到下面
    expect(orient([[0, 0], [0, 1]], { turn: 1, flipped: false })).toEqual([[0, 0], [1, 0]])
    expect(orient([[0, 0], [0, 1]], { turn: 2, flipped: false })).toEqual([[0, 1], [0, 0]])
  })
  it('去重后的朝向数与常识一致', () => {
    expect([L, S, O, I].map((s) => poses(s).length)).toEqual([8, 4, 1, 2])
    expect(poses(S, { mirror: false })).toHaveLength(2)
    expect(poses([[0, 0], [0, 1]], { mirror: false, ordered: true })).toHaveLength(4)
  })
  it('空棋盘上的放法数等于各朝向可平移位置之和，且都合法', () => {
    const free = () => true
    const all = placements(L, 9, 9, free)
    expect(all).toHaveLength(8 * 7 * 8)
    for (const p of all) expect(fits(free, 9, 9, p.cells)).toBe(true)
    expect(placements(O, 2, 2, (r, c) => !(r === 0 && c === 0))).toEqual([])
    expect(placements(I, 4, 4, free, { ok: (cells) => cells.some(([r, c]) => r === 0 && c === 0) })).toHaveLength(2)
  })
  it('出界、小数、负数坐标一律不合法', () => {
    const free = () => true
    for (const cells of [[[0, -1]], [[9, 0]], [[0.5, 0]], [[0, 9]]] as Shape[]) expect(fits(free, 9, 9, cells)).toBe(false)
    expect(sizeOf(moveTo(L, 0, 0))).toEqual({ h: 3, w: 2 })
  })
  it('连通区域只看上下左右', () => {
    const map = ['aab', 'cab', 'a.b']
    const found = regions(3, 3, (r, c) => (map[r]![c] === '.' ? null : map[r]![c]!))
    expect(found.map((x) => [x.kind, x.cells.sort((a, b) => a - b)])).toEqual([['a', [0, 1, 4]], ['b', [2, 5, 8]], ['c', [3]], ['a', [6]]])
  })
  it('全满方块：差一格都不算', () => {
    const grid = Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c) => r >= 1 && r < 8 && c >= 2 && c < 9))
    const at = (r: number, c: number) => grid[r]![c]!
    expect(fullSquare(at, 9, 9, 7)).toEqual([1, 2])
    grid[4]![5] = false
    expect(fullSquare(at, 9, 9, 7)).toBeNull()
  })
  it('摆放时始终贴在棋盘内，换块后重来，套用已知放法位置一致', async () => {
    const shape = ref<Shape | null>(L)
    const p = usePlacing({ shape: () => shape.value, h: 9, w: 9, legal: (cells) => fits(() => true, 9, 9, cells) })
    expect(p.legal.value).toBe(false)
    for (const [r, c] of [[0, 0], [8, 8], [0, 8], [8, 0]]) for (let i = 0; i < 4; i++) { p.aim(r!, c!); p.rotate(); expect(p.legal.value, `${r},${c}`).toBe(true) }
    for (const want of placements(L, 9, 9, () => true).filter((_, i) => i % 37 === 0)) { p.apply(want); expect(p.placed.value).toEqual(want.cells) }
    shape.value = O
    await nextTick()
    expect(p.anchor.value).toBeNull()
  })
})

describe('扑克', () => {
  it('54 张不重复，点数与花色正确', () => {
    expect(new Set(deck(true)).size).toBe(54)
    expect(deck()).toHaveLength(52)
    expect([pointOf('S2'), pointOf('HT'), pointOf('DA'), pointOf('X1'), pointOf('X2')]).toEqual([2, 10, 14, 15, 16])
    expect([faceOf('HT'), cardName('HT'), cardName('X2'), isRed('X2'), isRed('S3')]).toEqual(['10', '红桃10', '大王', true, false])
  })
})

describe('手牌', () => {
  const click = async (host: HTMLElement, i: number) => { host.querySelectorAll<HTMLElement>('.held')[i]!.click(); await nextTick() }
  it('多选可以逐张切换；不能选的点了没反应', async () => {
    const props = reactive({ cards: ['S3', 'H4', 'D5'], multiple: true, modelValue: [] as string[], 'onUpdate:modelValue': (v: string[]) => { props.modelValue = v }, usable: (c: string) => c !== 'D5' })
    const host = mount(CardFan, props)
    await click(host, 0); await click(host, 1); await click(host, 2)
    expect(props.modelValue).toEqual(['S3', 'H4'])
    await click(host, 0)
    expect(props.modelValue).toEqual(['H4'])
  })
  it('单选点两下确认；direct 时鼠标一下就确认，触屏仍要两下', async () => {
    const confirm = vi.fn()
    const props = reactive({ cards: ['S3', 'H4'], direct: false, modelValue: [] as string[], 'onUpdate:modelValue': (v: string[]) => { props.modelValue = v }, onConfirm: confirm })
    const host = mount(CardFan, props)
    await click(host, 1)
    expect([props.modelValue, confirm.mock.calls.length]).toEqual([['H4'], 0])
    await click(host, 1)
    expect(confirm).toHaveBeenCalledWith('H4')
    props.direct = true
    await nextTick(); await click(host, 0)
    expect(confirm).toHaveBeenLastCalledWith('S3')
    const down = new Event('pointerdown', { bubbles: true }); Object.assign(down, { pointerType: 'touch', button: 0 })
    host.querySelector('.held')!.dispatchEvent(down)
    confirm.mockClear()
    await click(host, 0)
    expect(confirm).not.toHaveBeenCalled()
  })
})

describe('竞价条', () => {
  it('金额收在范围内，下限抬高时跟着抬；快捷金额去重并过滤越界', async () => {
    const bid = vi.fn()
    const props = reactive({ min: 5, max: 20, modelValue: 0, 'onUpdate:modelValue': (v: number) => { props.modelValue = v }, quick: [{ label: '半池', value: 10 }, { label: '满池', value: 10 }, { label: '全下', value: 20 }, { label: '太多', value: 99 }], onBid: bid, pass: '弃权' })
    const host = mount(BidBar, props)
    await nextTick()
    expect(props.modelValue).toBe(5)
    expect([...host.querySelectorAll('.chip')].map((c) => c.textContent)).toEqual(['半池', '全下'])
    props.min = 12; await nextTick(); await nextTick()
    expect(props.modelValue).toBe(12)
    ;[...host.querySelectorAll('button')].find((b) => b.textContent!.startsWith('出'))!.click()
    expect(bid).toHaveBeenCalledWith(12)
  })
  it('出不起时只剩放弃', async () => {
    const pass = vi.fn()
    const host = mount(BidBar, { min: 9, max: 3, pass: '弃权', blocked: '钱不够', onPass: pass })
    expect(host.textContent).toContain('钱不够')
    const buttons = host.querySelectorAll('button')
    expect(buttons).toHaveLength(1)
    buttons[0]!.click()
    expect(pass).toHaveBeenCalled()
  })
})
