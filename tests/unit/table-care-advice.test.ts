// @vitest-environment jsdom
/** 牌桌上的按钮、预览和理由要和引擎真正会做的一样：可选的都列出来，数字不少报，做不到的不建议。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, shallowReactive, type App, type Component } from 'vue'
import AzulBoard from '../../src/games/azul/BoardSvg.vue'
import { engine as azul } from '../../src/games/azul/engine'
import { explain as azulWhy } from '../../src/games/azul/explain'
import { CENTER, MARKER } from '../../src/games/azul/rules'
import { engine as burgundy } from '../../src/games/burgundy/engine'
import Burgundy from '../../src/games/burgundy/View.vue'
import { engine as catan } from '../../src/games/catan/engine'
import { explain as catanWhy } from '../../src/games/catan/explain'
import { PLENTY } from '../../src/games/catan/data'
import Catan from '../../src/games/catan/View.vue'
import { engine as words } from '../../src/games/codenames/engine'
import { explain as wordsWhy } from '../../src/games/codenames/explain'
import Codenames from '../../src/games/codenames/View.vue'
import { explain as davinciWhy } from '../../src/games/davinci/explain'
import { engine as davinci } from '../../src/games/davinci/engine'
import { relayStuck } from '../../src/games/davinci/rules'
import { engine as incan } from '../../src/games/incan/engine'
import { explain as incanWhy } from '../../src/games/incan/explain'
import { engine as kingdomino } from '../../src/games/kingdomino/engine'
import { bestGain, explain as kingWhy } from '../../src/games/kingdomino/explain'
import { engine as kittens } from '../../src/games/kittens/engine'
import { isBomb, kindOf } from '../../src/games/kittens/data'
import Kittens from '../../src/games/kittens/View.vue'
import { engine as vegas } from '../../src/games/lasvegas/engine'
import Vegas from '../../src/games/lasvegas/View.vue'
import { unlocated, unseen } from '../../src/games/loveletter/belief'
import { engine as love } from '../../src/games/loveletter/engine'
import { GROUPS, STATION, UTILITY } from '../../src/games/monopoly/data'
import { engine as monopoly } from '../../src/games/monopoly/engine'
import { explain as monopolyWhy } from '../../src/games/monopoly/explain'
import { lotOps } from '../../src/games/monopoly/ops'
import { explain as seaWhy } from '../../src/games/seasalt/explain'
import { engine as sea } from '../../src/games/seasalt/engine'
import { explain as unoWhy } from '../../src/games/uno/explain'
import { engine as uno } from '../../src/games/uno/engine'
import { seats, start } from './helpers'

/* eslint-disable @typescript-eslint/no-explicit-any */
vi.mock('../../src/design-system/sound', () => ({ play: vi.fn(), vibrate: vi.fn() }))
let app: App | undefined
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} })
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
})
afterEach(() => { app?.unmount(); app = undefined; document.body.replaceChildren(); vi.unstubAllGlobals() })
const ctx = { rand: 1, now: 0 }
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v))
const people = (s: any): number => (s.hands ?? s.players ?? s.marks ?? s.chips).length
async function table(view: Component, engine: any, state: any, seat: number) {
  const host = document.body.appendChild(document.createElement('div')), sent: any[] = []
  const session = shallowReactive<any>({ mode: 'local', state: engine.view?.(state, seat) ?? state, mySeat: seat, active: engine.active(state), isMyTurn: engine.active(state).includes(seat), players: seats(people(state)), result: null, busy: false, dispatch: (a: any) => sent.push(a), onEvents: () => () => {} })
  app = createApp(view, { session, conn: null })
  app.mount(host)
  await nextTick()
  const all = (selector: string) => [...host.querySelectorAll<HTMLElement>(selector)]
  const click = async (selector: string, n = 0) => { const el = all(selector)[n]; if (!el) throw new Error('没有 ' + selector); el.dispatchEvent(new MouseEvent('click', { bubbles: true })); await nextTick() }
  return { host, session, sent, all, click, text: (selector: string) => all(selector).map((e) => e.textContent!.replace(/\s+/g, ' ').trim()) }
}

describe('按钮和预览', () => {
  it('勃艮第：两颗骰子都能拿这块时都给按钮，点哪个就用哪颗', async () => {
    let s: any, seat = -1
    for (let seed = 1; seed < 200 && seat < 0; seed++) {
      s = burgundy.reduce(start(burgundy, 2, {}, seed).state, start(burgundy, 2, {}, seed).state.order[0]!, { type: 'roll' }, { rand: seed * 7919, now: 0 }).state
      const who = s.order[0], [a, b] = s.players[who].dice
      if (Math.abs(a - b) === 1 && s.players[who].workers >= 1) seat = who
    }
    expect(seat).toBeGreaterThanOrEqual(0)
    const p = s.players[seat], tile = s.depots[p.dice[0] - 1].tiles[0]
    const t = await table(Burgundy, burgundy, s, seat)
    await t.click(`[data-tile="${tile}"].on`)
    expect(t.text('.detail .ui-button')).toEqual([`用 ${p.dice[0]} 点拿`, `用 ${p.dice[1]} 点拿（1 工人）`])
    await t.click('.detail .ui-button', 1)
    expect(t.sent).toEqual([{ type: 'take', die: 1, tile, drop: null }])
    expect(burgundy.validate(s, seat, t.sent[0], ctx)).toBeNull()
  })

  it('拉斯维加斯：借一颗后，台面、读屏和按钮都按借到的数量写', async () => {
    let s: any = start(vegas, 2, { chips: true, neutral: false, extVersion: 1, xNudge: true } as any, 3).state, checked = 0
    const base = s, seat = vegas.active(s)[0]!
    for (let rand = 1; rand < 400 && !checked; rand++) {
      s = vegas.reduce(base, seat, { type: 'roll' }, { rand: rand * 65537, now: 0 }).state
      const t = await table(Vegas, vegas, s, seat)
      for (let face = 1; face <= 6 && !checked; face++) {
        if (vegas.validate(s, seat, { type: 'place', face }, ctx)) continue
        await t.click(`[data-casino="${face}"]`)
        const from = t.all('[data-nudge]')[0]
        if (!from) continue
        const count = () => Number(t.text(`[data-casino="${face}"] .sign em`)[0]!.match(/\d+/)![0]), before = count()
        from.click(); await nextTick()
        expect(count()).toBe(before + 1)
        expect(t.all(`[data-casino="${face}"]`)[0]!.getAttribute('aria-label')).toContain(`可以押 ${before + 1} 颗`)
        expect(t.text('.ui-button')).toContain(`押下 ${before + 1} 颗`)
        checked++
      }
      app!.unmount(); app = undefined; document.body.replaceChildren()
    }
    expect(checked).toBe(1)
  })

  it('大富翁：银行缺房时拆酒店，按钮和理由写的退款就是实际到手的钱', () => {
    for (const houses of [0, 2, 4, 9]) {
      const s: any = copy(start(monopoly, 2, {}, 1).state), group = GROUPS[0]!, at = group[0]!
      for (const i of group) { s.owner[i] = 0; s.houses[i] = 5 }
      s.turn = 0; s.phase = 'manage'; s.bank.houses = houses
      const phase = ['manage', 'end', 'roll'].find((x) => { s.phase = x; return !monopoly.validate(s, 0, { type: 'sell', at }, ctx) })
      expect(phase).toBeTruthy()
      const got = monopoly.reduce(s, 0, { type: 'sell', at }, ctx).state.players[0]!.cash - s.players[0].cash
      expect(lotOps(s, 0, true, at).find((o) => o.type === 'sell')!.amount).toBe(got)
      expect(monopolyWhy(s, 0, { type: 'sell', at }).why).toContain(String(got))
    }
  })

  it('卡坦岛：银行没有的资源，丰收里不能选', async () => {
    const s: any = copy(start(catan, 3, {}, 1).state)
    s.phase = 'main'; s.turn = 0; s.bank = [1, 5, 5, 0, 5]
    s.devs[0][PLENTY] = 1; s.cards[0] = 1
    const t = await table(Catan, catan, s, 0)
    const dev = t.all('.dev').findIndex((e) => (e.dataset.tip ?? '').startsWith('丰收'))
    expect(dev).toBeGreaterThanOrEqual(0)
    await t.click('.dev', dev)
    const off = () => t.all('.picks .res').map((e) => (e as HTMLButtonElement).disabled)
    expect(off()).toEqual([false, false, false, true, false])
    await t.click('.picks .res', 0)
    // 只剩一块砖，选过就不能再选
    expect(off()).toEqual([true, false, false, true, false])
  })

  it('行动代号：选中的格子被队友先翻开，按钮跟着失效', async () => {
    let s: any = start(words, 6, { aiSpymaster: false } as any, 1).state
    const chief = words.active(s)[0]!
    s = words.reduce(s, chief, { type: 'clue', word: 'zebra', count: 3 }, ctx).state
    const [me, mate] = words.active(s) as [number, number], at = s.key.findIndex((k: number) => k === s.turn)
    const t = await table(Codenames, words, s, me)
    await t.click('.board .cell', at)
    const buttons = () => t.all('.guess button').slice(0, 2).map((b) => (b as HTMLButtonElement).disabled)
    expect(buttons()).toEqual([false, false])
    expect(wordsWhy(s, me, { type: 'mark', at }).text).toMatch(/^标记/)
    const marked = words.reduce(s, me, { type: 'mark', at }, ctx).state
    expect(wordsWhy(marked, me, { type: 'mark', at }).text).toMatch(/^取消标记/)
    t.session.state = words.view!(words.reduce(s, mate, { type: 'flip', at }, ctx).state, me)
    await nextTick()
    expect(buttons()).toEqual([true, true])
  })

  it('花砖：第一个从中央拿砖，地板预览先画起始标记', async () => {
    const board = copy(start(azul, 2, {}, 1).state.boards[0]!), host = document.body.appendChild(document.createElement('div'))
    for (const marker of [true, false]) {
      app = createApp(AzulBoard, { board, seat: 0, pick: { color: 2, count: 1, marker } })
      app.mount(host)
      host.querySelector('.row.floor')!.dispatchEvent(Object.assign(new Event('pointerenter'), { pointerType: 'mouse' })); await nextTick()
      expect([...host.querySelectorAll('.row.floor .maybe')].map((e) => e.getAttribute('href'))).toEqual(marker ? [`#az-${MARKER}`, '#az-2'] : ['#az-2'])
      app.unmount(); app = undefined
    }
  })

  it('炸弹猫：从底摸出局后，仍按公开的顶牌说话；公开预报记住全部四张', async () => {
    const s: any = copy(start(kittens, 3, { extVersion: 1, xBroadcast: true, xBottomDraw: 1 } as any, 2).state)
    const seat = s.turn, spare = s.deck.filter((c: number) => !isBomb(c)), bombs = s.deck.filter(isBomb)
    s.deck = [bombs[0], ...bombs.slice(1), ...spare]; s.publicTop = s.deck.at(-1)
    const four = s.deck.slice(-4).reverse()
    s.known = s.known.map((_: unknown, i: number) => (i === seat ? [...four, ...Array(s.deck.length - 5).fill(null), s.deck[0]] : [four[0]]))
    let t = await table(Kittens, kittens, s, seat)
    expect(t.all('.memo li:not(.cap)')).toHaveLength(5)
    app!.unmount(); document.body.replaceChildren()
    s.hands[seat] = s.hands[seat].filter((c: number) => kindOf(c) !== 'defuse'); s.counts[seat] = s.hands[seat].length
    const after: any = kittens.reduce(s, seat, { type: 'draw', bottom: true }, ctx).state
    expect(after.alive[seat]).toBe(false); expect(after.publicTop).toBe(four[0])
    t = await table(Kittens, kittens, after, seat)
    expect(t.host.textContent).toContain('你知道下一张安全')
    expect(t.text('.memo')[0]).toContain('公开')
  })
})

describe('理由和解说', () => {
  it('卡坦岛：同一个点数的两块地只算一次产出机会', () => {
    const s: any = copy(start(catan, 3, {}, 1).state)
    let at = -1, near: number[] = []
    for (let v = 0; v < 54 && at < 0; v++) {
      const seen = catanWhy(s, 0, { type: 'town', at: v }).why!.match(/\d+ 点/g) ?? []
      if (seen.length === 3) { at = v; near = seen.map((x) => parseInt(x)) }
    }
    const lands = s.numbers.map((n: number, h: number) => (near.includes(n) ? h : -1)).filter((h: number) => h >= 0)
    for (const h of lands) s.numbers[h] = 4
    expect(catanWhy(s, 0, { type: 'town', at }).why).toContain('36 种掷法里有 3 种')
  })

  it('大富翁：车站、公用事业和有抵押的色组，不说能盖房', () => {
    const buy = (group: number, spoil?: (s: any, lots: readonly number[]) => void) => {
      const s: any = copy(start(monopoly, 2, {}, 1).state), lots = GROUPS[group]!
      for (const i of lots.slice(1)) s.owner[i] = 0
      spoil?.(s, lots); s.forSale = lots[0]
      return monopolyWhy(s, 0, { type: 'buy' }).why!
    }
    expect(buy(UTILITY)).toContain('10 倍'); expect(buy(STATION)).toContain('4 座车站')
    expect(buy(UTILITY) + buy(STATION)).not.toContain('盖房')
    expect(buy(0)).toContain('还能盖房')
    expect(buy(0, (s, lots) => { s.mortgaged[lots[1]!] = true })).toContain('赎回')
  })

  it('印加宝藏：绳桥能用时不说回去空手，独自回营把路上的也算进去', () => {
    const s: any = copy(start(incan, 3, { extVersion: 1, xRopeBridge: 2, openCamp: true } as any, 1).state)
    s.path = []; s.hand = [0, 0, 0]
    expect(incanWhy(s, 0, { type: 'go' }).why).toContain('各得补给 2 颗')
    expect(incanWhy({ ...s, bridgeUsed: true }, 0, { type: 'go' }).why).toBe('手上和路上都没有宝石，回去也是空手')
    let found = 0
    for (let seed = 1; seed < 400 && !found; seed++) {
      let t: any = start(incan, 3, { openCamp: true } as any, seed).state
      for (let k = 0; k < 6 && t.phase === 'choose' && t.round === 1; k++) {
        const here = t.inside.map((x: boolean, i: number) => (x ? i : -1)).filter((i: number) => i >= 0)
        if (here.length === 1) break
        for (const i of here) t = incan.reduce(t, i, { type: k === 1 && i !== 0 ? 'back' : 'go' } as any, { rand: seed * 31 + k, now: 0 }).state
      }
      if (t.round !== 1 || t.phase !== 'choose' || !t.inside[0] || t.inside[1] || t.inside[2]) continue
      const last = { ...copy(t), round: 5, camp: [0, 60, 0] }, tip = incanWhy(last, 0, { type: 'go' }).why ?? ''
      if (!tip.includes('还差第一名')) continue
      const after: any = incan.reduce(last, 0, { type: 'back' } as any, ctx).state
      expect(tip).toContain(`还差第一名 ${60 - after.camp[0]} 分`)
      found++
    }
    expect(found).toBe(1)
  })

  it('多米诺王国：指定驿站时，最高收益算上驿站的 6 分', () => {
    const s: any = copy(start(kingdomino, 3, { extVersion: 1, xRoyalPost: true } as any, 8).state)
    let more = 0
    for (let id = 1; id <= 48; id++) {
      const k = { tiles: [{ id: 28, row: 0, col: 1, turn: 0 }, { id: 29, row: 1, col: 1, turn: 0 }], dropped: [] } as any
      if (id === 28 || id === 29) continue
      const plain = bestGain(s, k, id), post = bestGain(s, { ...k, post: id }, id)
      if (plain === null || post === null) continue
      expect(post).toBeGreaterThanOrEqual(plain)
      if (post > plain) more++
      s.kingdoms[0] = k; s.next = [{ id, seat: null }]
      if (post > 0) expect(kingWhy(s, 0, { type: 'pick', id, post: true }).why).toContain(`最多能多 ${post} 分`)
    }
    expect(more).toBeGreaterThan(0)
  })

  it('情书：确切知道在别人手里的牌，不算没露面', () => {
    const s: any = copy(start(love, 3, {}, 1).state)
    s.players.forEach((p: any, i: number) => { p.hand = [[1, 2], [8], [5]][i]; p.pile = [] }); s.open = []
    s.known = [[null, 8, null], [null, null, null], [null, null, null]]
    expect(unseen(s, 0)[8]).toBe(1); expect(unlocated(s, 0)[8]).toBe(0)
    expect(unlocated(s, 2)[8]).toBe(1)
  })

  it('达芬奇：接力要换的颜色没有暗牌了，只建议停手', () => {
    const s: any = copy(start(davinci, 2, { extVersion: 1, xColorRelay: true } as any, 1).state)
    s.phase = 'guess'; s.turn = 0; s.streak = 1; s.log = [{ seat: 0, to: 1, c: 0, n: 1, ok: true, k: 0 }]
    s.rows[1] = s.rows[1].map((t: any, i: number) => ({ ...t, c: i % 2, up: i % 2 === 1 }))
    expect(relayStuck(s)).toBe(true)
    expect(davinciWhy(s, 0, { type: 'stop' }).why).toContain('已经没有这个颜色的暗牌')
    s.rows[1] = s.rows[1].map((t: any) => ({ ...t, up: false }))
    expect(relayStuck(s)).toBe(false)
  })

  it('花砖：放地板的理由写实际多扣几分，不断言没有别的选择', () => {
    const s: any = copy(start(azul, 2, {}, 1).state)
    s.center = [1, 4, 4]; s.marker = true
    const why = azulWhy(s, 0, { type: 'take', from: CENTER, color: 4, row: -1 }).why
    expect(why).toBe('地板多占 3 格，轮末多扣 4 分')
    s.boards[0].floor = [0, 0, 0, 0, 0, 0, 0]
    expect(azulWhy(s, 0, { type: 'take', from: CENTER, color: 4, row: -1 }).why).toContain('不会再多扣分')
  })

  it('UNO 和海盐：等人补喊不说成抓到，看不到手牌时不断言抢先喊停', () => {
    const u: any = copy(start(uno, 2, { drawUntil: true } as any, 1).state)
    u.open = 1
    expect(unoWhy(u, 0, { type: 'wait' } as any).text).toBe('@1 没喊 UNO，可以抓')
    expect(unoWhy(u, 0, { type: 'catch' } as any).text).toBe('抓 @1')
    expect(unoWhy({ ...u, pending: 0 }, 0, { type: 'draw' }).text).toBe('摸牌')
    const s: any = copy(start(sea, 2, { extVersion: 1, xEarlyCall: true } as any, 1).state)
    s.phase = 'act'; s.table[0] = [[0, 1], [2, 3], [4, 5], [6, 7], [8, 9], [10, 11]]; s.hands[0] = [40, 41]; s.counts[0] = 2
    expect(seaWhy(sea.view!(s, 1), 0, { type: 'last' }).text).not.toContain('抢先')
  })
})
