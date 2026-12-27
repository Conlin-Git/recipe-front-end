import { describe, expect, it, vi } from 'vitest'
import { h, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { rngFrom, rollDie } from '../../src/games/core/rng'
import type { Difficulty, GameEvent, Seat } from '../../src/games/core/types'
import Console from '../../src/games/monopoly/Console.vue'
import { BOARD, CHANCE, FATE, GROUPS, lotAt, LOTS } from '../../src/games/monopoly/data'
import { engine, type MonopolyOptions } from '../../src/games/monopoly/engine'
import { explain } from '../../src/games/monopoly/explain'
import { lotOps } from '../../src/games/monopoly/ops'
import { alive, liquid, netWorth, redeemCost, rentOf, tradable, type Bundle, type MonopolyAction, type MonopolyState } from '../../src/games/monopoly/rules'
import TradeDialog from '../../src/games/monopoly/TradeDialog.vue'
import { feeText } from '../../src/games/monopoly/ui'
import { playToEnd, seats, start } from './helpers'

// 真弹窗要用浏览器接口，这里只看内容
vi.mock('../../src/components/common/BaseDialog.vue', () => ({ default: { setup: (_: unknown, { slots }: { slots: Record<string, () => unknown> }) => () => [slots.default!(), slots.footer!()] } }))

type Patch = (s: MonopolyState) => void
/** 造局面：座位 0 行动，牌堆与现金可改 */
function setup(players = 3, patch: Patch = () => {}, options: Partial<MonopolyOptions> = {}): MonopolyState {
  const s = JSON.parse(JSON.stringify(start(engine, players, options).state)) as MonopolyState
  s.start = s.turn = 0
  patch(s)
  return s
}
const own = (s: MonopolyState, seat: Seat, ...lots: number[]) => lots.forEach((at) => { s.owner[at] = seat })
/** 找一个能掷出指定点数的随机数 */
function randFor(a: number, b: number): number {
  for (let rand = 1; ; rand++) { const rng = rngFrom(rand); if (rollDie(rng) === a && rollDie(rng) === b) return rand }
}
const why = (s: MonopolyState, seat: Seat, action: unknown) => engine.validate(s, seat, action as MonopolyAction, { rand: 1, now: 0 })
function act(s: MonopolyState, seat: Seat, action: MonopolyAction, rand = 1): { state: MonopolyState; events: GameEvent[] } {
  expect(why(s, seat, action)).toBeNull()
  return engine.reduce(s, seat, action, { rand, now: 0 })
}
const roll = (s: MonopolyState, a: number, b: number) => act(s, s.turn, { type: 'roll' }, randFor(a, b))
const bundle = (part: Partial<Bundle> = {}): Bundle => ({ lots: [], cash: 0, pardons: 0, ...part })

describe('版图数据', () => {
  it('40 格标准结构', () => {
    expect(BOARD).toHaveLength(40)
    const count = (kind: string) => BOARD.filter((b) => b.kind === kind).length
    expect([count('lot'), count('station'), count('utility'), count('chance'), count('fate'), count('tax')]).toEqual([22, 4, 2, 3, 3, 2])
    expect(GROUPS.map((g) => g.length)).toEqual([2, 3, 3, 3, 3, 3, 3, 2, 4, 2])
    expect([0, 10, 20, 30].map((at) => BOARD[at]!.kind)).toEqual(['go', 'jail', 'parking', 'police'])
    expect(new Set(BOARD.filter((b) => 'price' in b).map((b) => b.name)).size).toBe(28)
    expect([CHANCE.length, FATE.length]).toEqual([16, 16])
  })
  it('经典数值：抽查价格、租金表、盖房成本', () => {
    expect(lotAt(1)).toMatchObject({ price: 60, house: 50, rent: [2, 10, 30, 90, 160, 250] })
    expect(lotAt(9)).toMatchObject({ price: 120, house: 50, rent: [8, 40, 100, 300, 450, 600] })
    expect(lotAt(19)).toMatchObject({ price: 200, house: 100, rent: [16, 80, 220, 600, 800, 1000] })
    expect(lotAt(24)).toMatchObject({ price: 240, house: 150, rent: [20, 100, 300, 750, 925, 1100] })
    expect(lotAt(29)).toMatchObject({ price: 280, house: 150, rent: [24, 120, 360, 850, 1025, 1200] })
    expect(lotAt(34)).toMatchObject({ price: 320, house: 200, rent: [28, 150, 450, 1000, 1200, 1400] })
    expect(lotAt(39)).toMatchObject({ price: 400, house: 200, rent: [50, 200, 600, 1400, 1700, 2000] })
    expect(LOTS.reduce((sum, at) => sum + lotAt(at).price, 0)).toBe(5690)
  })
})

describe('租金', () => {
  it('集齐同组空地翻倍，盖房后按表收，抵押的那块不收', () => {
    const s = setup(3, (d) => own(d, 1, 16, 18))
    expect(rentOf(s, 16, 7)).toBe(14)
    own(s, 1, 19)
    expect(rentOf(s, 16, 7)).toBe(28)
    s.houses[16] = 3
    expect(rentOf(s, 16, 7)).toBe(550)
    s.mortgaged[19] = true
    expect([rentOf(s, 19, 7), rentOf(s, 18, 7)]).toEqual([0, 28])
  })
  it('车站按持有数翻倍，公用事业按点数', () => {
    const s = setup(3, (d) => own(d, 1, 5, 12))
    expect([rentOf(s, 5, 7), rentOf(s, 5, 7, true), rentOf(s, 12, 7), rentOf(s, 12, 7, true)]).toEqual([25, 50, 28, 70])
    own(s, 1, 15, 25, 28)
    expect([rentOf(s, 5, 7), rentOf(s, 12, 7)]).toEqual([100, 70])
    own(s, 1, 35)
    expect(rentOf(s, 35, 7)).toBe(200)
  })
  it('踩到别人的地自动付租金；抵押中不付', () => {
    const base = setup(3, (d) => own(d, 1, 6))
    const paid = roll(base, 2, 4).state
    expect(paid.players.map((p) => p.cash)).toEqual([1494, 1506, 1500])
    const free = roll({ ...base, mortgaged: base.mortgaged.map((_, at) => at === 6) }, 2, 4).state
    expect(free.players.map((p) => p.cash)).toEqual([1500, 1500, 1500])
  })
})

describe('移动与监狱', () => {
  it('经过起点领 200，双数再走', () => {
    const a = roll(setup(2, (d) => { d.players[0]!.pos = 38; own(d, 0, 6) }), 4, 4).state
    expect([a.players[0]!.pos, a.players[0]!.cash, a.phase]).toEqual([6, 1700, 'roll'])
    expect(why(a, 0, { type: 'end' })).toContain('掷骰子')
    const b = roll(setup(2, (d) => { own(d, 0, 6) }), 2, 4).state
    expect(b.phase).toBe('end')
    expect(why(b, 0, { type: 'roll' })).not.toBeNull()
  })
  it('连续三次双数直接进监狱，不领起点钱', () => {
    let s = setup(2, (d) => own(d, 0, ...LOTS))
    s = roll(s, 1, 1).state
    // 落在命运格，牌面可能改变位置，重置后继续验证
    s = { ...s, phase: 'roll', again: true, doubles: 1, players: s.players.map((p) => ({ ...p, pos: 11, cash: 1500, jail: 0 })), debts: [] }
    s = roll(s, 2, 2).state
    expect([s.players[0]!.pos, s.doubles, s.phase]).toEqual([15, 2, 'roll'])
    s = roll(s, 3, 3).state
    expect([s.players[0]!.pos, s.players[0]!.jail, s.phase, s.players[0]!.cash]).toEqual([10, 1, 'end', 1500])
  })
  it('踩到「进监狱」立即入狱，路过探监格没事', () => {
    const jailed = roll(setup(2, (d) => { d.players[0]!.pos = 24 }), 2, 4).state
    expect([jailed.players[0]!.pos, jailed.players[0]!.jail]).toEqual([10, 1])
    const visit = roll(setup(2, (d) => { d.players[0]!.pos = 4 }), 2, 4).state
    expect([visit.players[0]!.pos, visit.players[0]!.jail]).toEqual([10, 0])
  })
  const jailed = (jail: number, patch: Patch = () => {}) => setup(2, (d) => { d.players[0]!.pos = 10; d.players[0]!.jail = jail; own(d, 0, ...LOTS); patch(d) })
  it('出狱三种方式', () => {
    const paid = act(jailed(1), 0, { type: 'bail' }).state
    expect([paid.players[0]!.jail, paid.players[0]!.cash, paid.phase]).toEqual([0, 1450, 'roll'])
    const card = act(jailed(1, (d) => d.players[0]!.pardons.push(0)), 0, { type: 'pardon' }).state
    expect([card.players[0]!.jail, card.players[0]!.pardons, card.players[0]!.cash]).toEqual([0, [], 1500])
    expect(why(jailed(1), 0, { type: 'pardon' })).not.toBeNull()
    // 双数出狱：按点数走，但不能再掷
    const lucky = roll(jailed(1), 4, 4).state
    expect([lucky.players[0]!.jail, lucky.players[0]!.pos, lucky.phase]).toEqual([0, 18, 'end'])
  })
  it('前两回合没掷出双数继续蹲，第三回合强制付 50 并走', () => {
    const stay = roll(jailed(1), 1, 2).state
    expect([stay.players[0]!.jail, stay.players[0]!.pos, stay.phase]).toEqual([2, 10, 'end'])
    const out = roll(jailed(3), 1, 2).state
    expect([out.players[0]!.jail, out.players[0]!.pos, out.players[0]!.cash]).toEqual([0, 13, 1450])
    // 付不起罚款：先筹钱，付清后自动走
    const broke = roll(jailed(3, (d) => { d.players[0]!.cash = 10 }), 1, 2).state
    expect([broke.phase, broke.players[0]!.pos]).toEqual(['debt', 10])
    const free = act(broke, 0, { type: 'mortgage', at: 39 }).state
    expect([free.phase, free.players[0]!.pos, free.players[0]!.cash]).toEqual(['end', 13, 160])
  })
})

describe('盖房与抵押', () => {
  const orange = (patch: Patch = () => {}) => setup(2, (d) => { own(d, 0, 16, 18, 19); d.players[0]!.cash = 5000; d.phase = 'end'; patch(d) })
  it('必须集齐且均衡，第五级是酒店', () => {
    expect(why(setup(2, (d) => own(d, 0, 16, 18)), 0, { type: 'build', at: 16 })).toContain('集齐')
    let s = act(orange(), 0, { type: 'build', at: 16 }).state
    expect(why(s, 0, { type: 'build', at: 16 })).toContain('均衡')
    for (let level = 1; level <= 5; level++) for (const at of [16, 18, 19]) if (s.houses[at]! < level) s = act(s, 0, { type: 'build', at }).state
    expect([16, 18, 19].map((at) => s.houses[at])).toEqual([5, 5, 5])
    expect(s.bank).toEqual({ houses: 32, hotels: 9 })
    expect(s.players[0]!.cash).toBe(5000 - 15 * 100)
    expect(why(s, 0, { type: 'build', at: 16 })).toContain('酒店')
    const sold = act(s, 0, { type: 'sell', at: 18 }).state
    expect([sold.houses[18], sold.players[0]!.cash, sold.bank]).toEqual([4, 3550, { houses: 28, hotels: 10 }])
    expect(why(sold, 0, { type: 'sell', at: 18 })).toContain('均衡')
  })
  it('银行房子不够时不能盖；拆酒店直接拆到够为止', () => {
    expect(why(orange((d) => { d.bank.houses = 0 }), 0, { type: 'build', at: 16 })).toContain('银行')
    const s = act(orange((d) => { [16, 18, 19].forEach((at) => { d.houses[at] = 5 }); d.bank = { houses: 2, hotels: 9 } }), 0, { type: 'sell', at: 16 }).state
    expect([s.houses[16], s.bank, s.players[0]!.cash]).toEqual([2, { houses: 0, hotels: 10 }, 5150])
  })
  it('抵押得半价，赎回加 10%；有房不能抵押，抵押中不能盖', () => {
    const s = act(orange(), 0, { type: 'mortgage', at: 19 }).state
    expect(s.players[0]!.cash).toBe(5100)
    expect(why(s, 0, { type: 'build', at: 16 })).toContain('赎回')
    expect(redeemCost(19)).toBe(110)
    expect(act(s, 0, { type: 'redeem', at: 19 }).state.players[0]!.cash).toBe(4990)
    expect(why(act(orange(), 0, { type: 'build', at: 16 }).state, 0, { type: 'mortgage', at: 18 })).toContain('房子')
  })
})

describe('买地与拍卖', () => {
  const landed = (options: Partial<MonopolyOptions> = {}) => roll(setup(3, () => {}, options), 2, 4).state
  it('买下或流转到拍卖，轮流加价，最后一人成交', () => {
    const s = landed()
    expect([s.phase, s.forSale]).toEqual(['buy', 6])
    const bought = act(s, 0, { type: 'buy' }).state
    expect([bought.owner[6], bought.players[0]!.cash, bought.phase]).toEqual([0, 1400, 'end'])
    let a = act(s, 0, { type: 'decline' }).state
    expect([a.phase, engine.active(a)]).toEqual(['auction', [1]])
    expect(why(a, 1, { type: 'bid', amount: 5 })).toContain('至少')
    expect(why(a, 1, { type: 'bid', amount: 1501 })).toContain('现金')
    expect(why(a, 2, { type: 'bid', amount: 20 })).toContain('没轮到')
    a = act(a, 1, { type: 'bid', amount: 20 }).state
    a = act(a, 2, { type: 'pass' }).state
    a = act(a, 0, { type: 'bid', amount: 60 }).state
    a = act(a, 1, { type: 'pass' }).state
    expect([a.phase, a.owner[6], a.players[0]!.cash, a.auction]).toEqual(['end', 0, 1440, null])
  })
  it('全部放弃则流拍；关闭拍卖时直接结束', () => {
    let a = act(landed(), 0, { type: 'decline' }).state
    for (const seat of [1, 2, 0]) a = act(a, seat, { type: 'pass' }).state
    expect([a.phase, a.owner[6]]).toEqual(['end', null])
    expect(act(landed({ auctions: false }), 0, { type: 'decline' }).state.phase).toBe('end')
  })
  it('出不起最低价的人自动跳过', () => {
    const poor = landed()
    poor.players[1]!.cash = 5
    expect(engine.active(act(poor, 0, { type: 'decline' }).state)).toEqual([2])
  })
})

describe('交易', () => {
  const base = () => setup(3, (d) => { own(d, 0, 1, 16); own(d, 1, 3, 18, 19); d.players[0]!.pardons = [1] })
  const offer = (give: Partial<Bundle>, want: Partial<Bundle>, to = 1): MonopolyAction => ({ type: 'offer', to, give: bundle(give), want: bundle(want) })
  it('接受后地、现金、出狱卡同时换手，拒绝则原样返回', () => {
    const s = act(base(), 0, offer({ lots: [16], cash: 100, pardons: 1 }, { lots: [3] })).state
    expect([s.phase, engine.active(s)]).toEqual(['trade', [1]])
    expect(why(s, 0, { type: 'accept' })).not.toBeNull()
    const ok = act(s, 1, { type: 'accept' }).state
    expect([ok.owner[16], ok.owner[3], ok.players[0]!.cash, ok.players[1]!.cash, ok.players[1]!.pardons, ok.phase]).toEqual([1, 0, 1400, 1600, [1], 'roll'])
    const no = act(s, 1, { type: 'reject' }).state
    expect([no.owner, no.phase, no.trade]).toEqual([base().owner, 'roll', null])
  })
  it('挡住不合法的提议', () => {
    const s = base()
    for (const bad of [offer({ lots: [3] }, { lots: [18] }), offer({ lots: [1, 1] }, { lots: [3] }), offer({}, { lots: [3] }), offer({ lots: [1] }, {}), offer({ cash: 9999 }, { lots: [3] }), offer({ cash: 5 }, { cash: 9 }),
      offer({ cash: -5 }, { lots: [3] }), offer({ cash: 1.5 }, { lots: [3] }), offer({ lots: [1] }, { lots: [3] }, 0), offer({ lots: [1] }, { lots: [3] }, 9), offer({ lots: [1] }, { pardons: 1 }), { type: 'offer', to: 1 }, { type: 'offer', to: 1, give: null, want: {} }])
      expect(why(s, 0, bad), JSON.stringify(bad)).not.toBeNull()
    own(s, 1, 16)
    s.houses[18] = 1
    expect(tradable(s, 1, 19)).toBe(false)
    expect(why(s, 0, offer({ lots: [1] }, { lots: [19] }))).toContain('房子')
  })
  it('每回合最多发起三次', () => {
    let s = base()
    for (let i = 0; i < 3; i++) s = act(act(s, 0, offer({ cash: 10 }, { lots: [3] })).state, 1, { type: 'reject' }).state
    expect(why(s, 0, offer({ cash: 10 }, { lots: [3] }))).toContain('用完')
  })
})

describe('欠款与破产', () => {
  /** 座位 0 走 6 步踩到座位 1 的满级酒店 */
  const hit = (patch: Patch) => roll(setup(3, (d) => { own(d, 1, 6, 8, 9); [6, 8, 9].forEach((at) => { d.houses[at] = 5 }); d.bank.hotels = 9; patch(d) }), 2, 4).state
  it('筹够钱自动付清，付得起时不能宣布破产', () => {
    const s = hit((d) => { d.players[0]!.cash = 400; own(d, 0, 39) })
    expect([s.phase, engine.active(s)]).toEqual(['debt', [0]])
    expect(why(s, 0, { type: 'bankrupt' })).toContain('付得起')
    const ok = act(s, 0, { type: 'mortgage', at: 39 }).state
    expect([ok.phase, ok.players[0]!.cash, ok.players[1]!.cash]).toEqual(['end', 50, 2050])
  })
  it('破产时房屋半价变卖，地、现金、出狱卡全归债主', () => {
    const s = hit((d) => { d.players[0]!.cash = 100; own(d, 0, 1, 3); d.houses[1] = 1; d.bank.houses = 31; d.players[0]!.pardons = [0]; d.mortgaged[3] = true })
    const { state, events } = act(s, 0, { type: 'bankrupt' })
    expect([state.players[0]!.out, state.players[0]!.cash, state.owner[1], state.owner[3], state.mortgaged[3], state.houses[1]]).toEqual([true, 0, 1, 1, true, 0])
    expect([state.players[1]!.cash, state.players[1]!.pardons, state.bank.houses]).toEqual([1625, [0], 32])
    expect(events.some((e) => e.type === 'bankrupt')).toBe(true)
    expect(engine.result(state)).toBeNull()
    // 接手的大同在抵押中：付完利息才轮到下一位
    const next = act(state, 1, { type: 'hold' }).state
    expect([next.turn, next.phase, next.players[1]!.cash]).toEqual([1, 'roll', 1622])
  })
  it('欠银行破产则地产回到市场；只剩一人立即获胜', () => {
    const s = roll(setup(2, (d) => { d.players[0]!.cash = 50; own(d, 0, 1); d.mortgaged[1] = true }), 1, 3).state
    expect(s.phase).toBe('debt')
    const end = act(s, 0, { type: 'bankrupt' }).state
    expect([end.owner[1], end.mortgaged[1]]).toEqual([null, false])
    expect(engine.result(end)).toMatchObject({ winners: [1], scores: [0, 1500] })
    expect(engine.active(end)).toEqual([])
  })
  it('非行动玩家付不起生日礼金时由他自己筹钱，破产后回到当前玩家', () => {
    const birthday = FATE.findIndex((c) => c.effect.do === 'each')
    const s = roll(setup(3, (d) => { d.piles[1] = [birthday]; d.players[2]!.cash = 3; d.players[0]!.pos = 11 }), 2, 4).state
    expect([s.phase, engine.active(s), s.players[1]!.cash]).toEqual(['debt', [2], 1490])
    const next = act(s, 2, { type: 'bankrupt' }).state
    expect([next.turn, next.phase, next.players[0]!.cash]).toEqual([0, 'end', 1513])
  })
})

describe('钱不够还的时候', () => {
  const acts = async (s: MonopolyState) => (await renderToString(h(Console as Component, { s, me: 0, names: ['甲', '乙', '丙'], can: true, busy: false, playable: true, roomy: false, dice: null, rolling: false, drawn: null }))).replace(/<!--.*?-->/g, '')
  /** 0 号欠 1 号 1700 元，抵押、拆房都不够 */
  const broke = (patch: Patch = () => {}) => setup(3, (d) => { d.players[0]!.cash = 100; own(d, 0, 1, 5); own(d, 1, 39); d.phase = 'debt'; d.debts = [{ from: 0, to: 1, amount: 1700, why: '北京租金' }]; patch(d) })
  it('还能卖地给别人：交易按钮留着，提示也说一声', async () => {
    const s = broke()
    expect(why(s, 0, { type: 'bankrupt' })).toBeNull()
    const text = await acts(s)
    expect(text).toContain('宣布破产')
    expect(text).toMatch(/<button(?![^>]*disabled)[^>]*>(?:(?!<\/button>).)*交易/s)
    expect(text).toContain('可以试试把地卖给别人')
    // 真的谈成了，钱够了就自动付清
    const { state } = act(act(s, 0, { type: 'offer', to: 2, give: bundle({ lots: [1, 5] }), want: bundle({ cash: 1500 }) }).state, 2, { type: 'reject' })
    expect(state.phase).toBe('debt')
    const rich = broke((d) => { d.players[2]!.cash = 3000 })
    const sold = act(act(rich, 0, { type: 'offer', to: 2, give: bundle({ lots: [1, 5] }), want: bundle({ cash: 1600 }) }).state, 2, { type: 'accept' }).state
    expect([sold.debts.length, sold.players[0]!.cash, sold.players[0]!.out]).toEqual([0, 0, false])
  })
  it('没有地可卖、次数用完了，就不劝了', async () => {
    expect(await acts(broke((d) => { d.owner[1] = d.owner[5] = null }))).not.toContain('卖给别人')
    expect(await acts(broke((d) => { d.players[0]!.offers = 3 }))).not.toContain('卖给别人')
  })
})

describe('欠银行破产：地产逐块拍卖', () => {
  /** 座位 0 走 4 步踩到所得税 200 元，付不起，宣布破产 */
  const bust = (players: number, patch: Patch, options: Partial<MonopolyOptions> = {}) => {
    const s = roll(setup(players, (d) => { d.players[0]!.cash = 10; patch(d) }, options), 1, 3).state
    expect([s.phase, engine.active(s)]).toEqual(['debt', [0]])
    return act(s, 0, { type: 'bankrupt' })
  }
  it('一块接一块拍，抵押的先解除，破产者不参与，拍完才轮到下一位', () => {
    const { state, events } = bust(3, (d) => { own(d, 0, 1, 3, 5); d.houses[1] = d.houses[3] = 1; d.bank.houses = 30; d.mortgaged[5] = true })
    expect(events.filter((e) => e.type === 'auction')).toEqual([{ type: 'auction', at: 1 }])
    expect([state.phase, state.auction, state.estate, state.turn]).toEqual(['auction', { at: 1, bid: 0, bidder: null, queue: [1, 2] }, [3, 5], 0])
    expect([state.bank.houses, state.houses[1], state.houses[3], state.mortgaged[5], state.owner[1], state.owner[5]]).toEqual([32, 0, 0, false, null, null])
    expect([state.players[0]!.out, state.players[0]!.cash]).toEqual([true, 0])
    expect(why(state, 0, { type: 'bid', amount: 10 })).not.toBeNull()
    let s = act(state, 1, { type: 'bid', amount: 20 }).state
    s = act(s, 2, { type: 'pass' }).state
    expect([s.owner[1], s.players[1]!.cash, s.phase, s.auction!.at, s.estate, s.turn]).toEqual([1, 1480, 'auction', 3, [5], 0])
    s = act(s, 1, { type: 'pass' }).state
    s = act(s, 2, { type: 'pass' }).state
    expect([s.owner[3], s.auction!.at, s.estate]).toEqual([null, 5, []])
    s = act(s, 1, { type: 'pass' }).state
    s = act(s, 2, { type: 'bid', amount: 10 }).state
    expect([s.owner[5], s.mortgaged[5], s.players[2]!.cash, s.auction, s.phase, s.turn, s.round]).toEqual([2, false, 1490, null, 'roll', 1, 1])
    expect(why(s, 1, { type: 'roll' })).toBeNull()
  })
  it('拍到一半没钱的人自动跳过，全都出不起就流拍并继续', () => {
    let s = bust(3, (d) => { own(d, 0, 1, 5, 12); d.mortgaged[1] = d.mortgaged[5] = d.mortgaged[12] = true; d.players[1]!.cash = 15; d.players[2]!.cash = 25 }).state
    s = act(s, 1, { type: 'bid', amount: 10 }).state
    s = act(s, 2, { type: 'pass' }).state
    // 座位 1 只剩 5 元，第二块地直接问座位 2
    expect([s.owner[1], s.players[1]!.cash, s.auction]).toEqual([1, 5, { at: 5, bid: 0, bidder: null, queue: [2] }])
    s = act(s, 2, { type: 'bid', amount: 20 }).state
    // 两人都出不起最低价：第三块流拍，直接轮到下一位
    expect([s.owner[5], s.players[2]!.cash, s.owner[12], s.phase, s.turn, s.auction]).toEqual([2, 5, null, 'roll', 1, null])
    const poor = bust(3, (d) => { own(d, 0, 1, 5); d.mortgaged[1] = d.mortgaged[5] = true; d.players[1]!.cash = d.players[2]!.cash = 9 })
    expect(poor.events.filter((e) => e.type === 'auction').map((e) => e.at)).toEqual([1, 5])
    expect([poor.state.owner[1], poor.state.owner[5], poor.state.phase, poor.state.turn]).toEqual([null, null, 'roll', 1])
  })
  it('关闭「不买就拍卖」时直接变回无主；只剩一人时不再拍卖', () => {
    const off = bust(3, (d) => { own(d, 0, 1, 5); d.mortgaged[1] = d.mortgaged[5] = true }, { auctions: false }).state
    expect([off.owner[1], off.mortgaged[1], off.auction, off.phase, off.turn]).toEqual([null, false, null, 'roll', 1])
    const last = bust(2, (d) => { own(d, 0, 1, 5); d.mortgaged[1] = d.mortgaged[5] = true })
    expect([last.state.phase, last.state.auction, last.events.some((e) => e.type === 'auction')]).toEqual(['over', null, false])
    expect(engine.result(last.state)).toMatchObject({ winners: [1] })
  })
  it('接手的人付不起利息也破产：两人的地一起拍，再轮到场上的下一位', () => {
    // 座位 0 欠座位 1 租金破产，座位 1 现金全无，付不起接手的利息
    const s = roll(setup(4, (d) => { own(d, 1, 6); own(d, 0, 5, 39); d.mortgaged[5] = d.mortgaged[39] = true; d.players[0]!.cash = 5; d.players[1]!.cash = 0; d.mortgaged[6] = false }), 2, 4).state
    const claim = act(s, 0, { type: 'bankrupt' }).state
    expect([claim.phase, engine.active(claim), claim.players[1]!.cash, claim.owner[39], claim.turn]).toEqual(['claim', [1], 5, 1, 0])
    const debt = act(claim, 1, { type: 'hold' }).state
    expect([debt.phase, engine.active(debt), debt.debts]).toEqual(['debt', [1], [{ from: 1, to: null, amount: 30, why: '抵押利息' }]])
    // 还能抵押桂林筹到钱时不许破产；付清后轮到下一位
    expect(why(debt, 1, { type: 'bankrupt' })).toContain('付得起')
    const saved = act(debt, 1, { type: 'mortgage', at: 6 }).state
    expect([saved.players[1]!.cash, saved.phase, saved.turn, saved.debts]).toEqual([25, 'roll', 1, []])
    const doomed = { ...debt, mortgaged: debt.mortgaged.map((m, at) => m || at === 6) }
    let end = act(doomed, 1, { type: 'bankrupt' }).state
    expect([end.phase, end.auction!.at, end.estate, end.auction!.queue, end.mortgaged[39]]).toEqual(['auction', 5, [6, 39], [2, 3], false])
    for (let lot = 0; lot < 3; lot++) { end = act(end, 2, { type: 'bid', amount: 10 }).state; end = act(end, 3, { type: 'pass' }).state }
    expect([end.owner[5], end.owner[6], end.owner[39], end.players[2]!.cash, end.phase, end.turn]).toEqual([2, 2, 2, 1470, 'roll', 2])
  })
})

describe('接手抵押地', () => {
  const offer = (give: Partial<Bundle>, want: Partial<Bundle>, to = 1): MonopolyAction => ({ type: 'offer', to, give: bundle(give), want: bundle(want) })
  /** 座位 0 用自己抵押中的重庆换座位 1 抵押中的北京 */
  const swap = (patch: Patch = () => {}) => setup(3, (d) => { own(d, 0, 19); own(d, 1, 39, 1); d.mortgaged[19] = d.mortgaged[39] = true; patch(d) })
  const accepted = (s: MonopolyState, action = offer({ lots: [19] }, { lots: [39] })) => act(act(s, 0, action).state, 1, { type: 'accept' }).state
  it('交易：可以当场赎回，也可以只付 10%，之后回到原来的阶段', () => {
    const s = accepted(swap())
    expect([s.phase, s.owner[19], s.owner[39], engine.active(s)]).toEqual(['claim', 1, 0, [1]])
    // 只能赎回刚接手的地，也不能做别的
    expect(why(s, 1, { type: 'redeem', at: 39 })).not.toBeNull()
    expect(why(s, 0, { type: 'roll' })).not.toBeNull()
    expect(lotOps(s, 1, true, 19)).toMatchObject([{ type: 'redeem', amount: -110, problem: null }])
    const redeemed = act(s, 1, { type: 'redeem', at: 19 })
    expect(redeemed.events.filter((e) => e.type === 'pay').map((e) => [e.from, e.to, e.amount])).toEqual([[1, null, 110]])
    expect([redeemed.state.mortgaged[19], redeemed.state.players[1]!.cash, redeemed.state.phase, engine.active(redeemed.state)]).toEqual([false, 1390, 'claim', [0]])
    const held = act(redeemed.state, 0, { type: 'hold' })
    expect(held.events.filter((e) => e.type === 'pay').map((e) => [e.from, e.to, e.amount])).toEqual([[0, null, 20]])
    // 掷骰前谈的交易，处理完还能掷骰
    expect([held.state.mortgaged[39], held.state.players[0]!.cash, held.state.phase, held.state.turn]).toEqual([true, 1480, 'roll', 0])
    // 以后再赎回照常再付 10%
    expect(act(held.state, 0, { type: 'redeem', at: 39 }).state.players[0]!.cash).toBe(1480 - 220)
    const after = act(act(accepted(swap((d) => { d.phase = 'end' })), 1, { type: 'hold' }).state, 0, { type: 'hold' }).state
    expect(after.phase).toBe('end')
  })
  it('一次接手多块：赎回一部分，其余只付利息', () => {
    let s = accepted(setup(2, (d) => { own(d, 0, 5, 19, 28); d.mortgaged[5] = d.mortgaged[19] = d.mortgaged[28] = true }), offer({ lots: [5, 19, 28] }, { cash: 100 }))
    s = act(s, 1, { type: 'redeem', at: 19 }).state
    expect([s.phase, engine.active(s), s.players[1]!.cash]).toEqual(['claim', [1], 1290])
    s = act(s, 1, { type: 'hold' }).state
    // 车站 10 元，自来水厂 75 的 10% 向上取整为 8 元
    expect([s.players[1]!.cash, s.mortgaged[5], s.mortgaged[19], s.mortgaged[28], s.phase]).toEqual([1272, true, false, true, 'roll'])
  })
  it('没抵押的地换手不收费，也不多出一步', () => {
    const s = accepted(swap(), offer({ cash: 50 }, { lots: [1] }))
    expect([s.phase, s.players[0]!.cash, s.players[1]!.cash]).toEqual(['roll', 1450, 1550])
  })
  it('付不起利息的交易提不出来，双方都算上交易里的现金', () => {
    expect(why(swap((d) => { d.players[0]!.cash = 19 }), 0, offer({ lots: [19] }, { lots: [39] }))).toContain('你的现金不够付接手抵押地的利息 20 元')
    expect(why(swap((d) => { d.players[1]!.cash = 9 }), 0, offer({ lots: [19] }, { lots: [39] }))).toContain('对方现金不够付接手抵押地的利息 10 元')
    expect(why(swap((d) => { d.players[1]!.cash = 9 }), 0, offer({ lots: [19], cash: 1 }, { lots: [39] }))).toBeNull()
    expect(why(swap((d) => { d.players[0]!.cash = 100 }), 0, offer({ lots: [19], cash: 81 }, { lots: [39] }))).toContain('利息')
    expect(why(swap((d) => { d.players[0]!.cash = 100 }), 0, offer({ lots: [19], cash: 80 }, { lots: [39] }))).toBeNull()
  })
  it('筹钱时卖掉抵押地：买家先付利息，欠款随后结清', () => {
    const debt = roll(setup(3, (d) => { d.players[0]!.cash = 50; own(d, 0, 19); d.mortgaged[19] = true }), 1, 3).state
    const s = accepted(debt, offer({ lots: [19] }, { cash: 160 }))
    expect([s.phase, engine.active(s), s.debts.length]).toEqual(['claim', [1], 1])
    const done = act(s, 1, { type: 'hold' }).state
    expect([done.players.map((p) => p.cash), done.phase, done.debts]).toEqual([[10, 1330, 1500], 'end', []])
  })
  it('破产接手：两种付法金额不同，都在付完后轮到下一位', () => {
    const s = roll(setup(3, (d) => { own(d, 1, 9); own(d, 0, 39); d.mortgaged[39] = true; d.players[0]!.cash = 3; d.players[0]!.pos = 3 }), 2, 4).state
    const claim = act(s, 0, { type: 'bankrupt' }).state
    expect([claim.phase, engine.active(claim), claim.owner[39], claim.players[1]!.cash]).toEqual(['claim', [1], 1, 1503])
    const hold = act(claim, 1, { type: 'hold' }).state, redeem = act(claim, 1, { type: 'redeem', at: 39 }).state
    expect([hold.players[1]!.cash, hold.mortgaged[39], hold.phase, hold.turn]).toEqual([1483, true, 'roll', 1])
    expect([redeem.players[1]!.cash, redeem.mortgaged[39], redeem.phase, redeem.turn]).toEqual([1283, false, 'roll', 1])
  })
  it('更新前开始的对局没有新字段：照样能走；付不起利息时筹款或破产，再回到原阶段', () => {
    // 更新前就提出、没算利息的交易
    const old = swap((d) => { d.players[1]!.cash = 4; d.phase = 'trade'; d.trade = { from: 0, to: 1, give: bundle({ lots: [19] }), want: bundle({ lots: [39] }), back: 'roll' } })
    for (const key of ['claims', 'estate', 'back'] as const) delete old[key]
    const claim = act(old, 1, { type: 'accept' }).state
    const debt = act(claim, 1, { type: 'hold' }).state
    expect([debt.phase, engine.active(debt)]).toEqual(['claim', [0]])
    const owing = act(debt, 0, { type: 'hold' }).state
    expect([owing.phase, engine.active(owing), owing.players[1]!.cash]).toEqual(['debt', [1], 4])
    const raised = act(owing, 1, { type: 'mortgage', at: 1 }).state
    expect([raised.phase, raised.turn, raised.players[1]!.cash]).toEqual(['roll', 0, 24])
    // 连敦煌也抵押了：只能破产，拍完两块地后座位 0 照常掷骰
    let s = act({ ...owing, mortgaged: owing.mortgaged.map((m, at) => m || at === 1) }, 1, { type: 'bankrupt' }).state
    expect([s.phase, s.auction, s.estate]).toEqual(['auction', { at: 1, bid: 0, bidder: null, queue: [2, 0] }, [19]])
    for (let lot = 0; lot < 2; lot++) { s = act(s, 2, { type: 'pass' }).state; s = act(s, 0, { type: 'pass' }).state }
    expect([s.phase, s.turn, s.owner[19]]).toEqual(['roll', 0, null])
    const plain = setup(2)
    for (const key of ['claims', 'estate', 'back'] as const) delete plain[key]
    expect(roll(plain, 2, 4).state.phase).toBe('buy')
  })
  it('行动区与交易窗写明费用，并给出两种付法', async () => {
    const html = async (view: unknown, props: object) => (await renderToString(h(view as Component, props))).replace(/<!--.*?-->/g, '')
    const panel = (s: MonopolyState, me: Seat, can = true) => html(Console, { s, me, names: ['甲', '乙', '丙'], can, busy: false, playable: true, roomy: false, dice: null, rolling: false, drawn: null })
    const button = (page: string, text: string) => page.match(/<button[^]*?<\/button>/g)?.find((b) => b.includes(text))
    const s = swap(), action = offer({ lots: [19] }, { lots: [39] }), fees = '接手抵押地要付利息：甲 ¥20，乙 ¥10'
    expect(await panel(act(s, 0, action).state, 1)).toContain(fees)
    const page = await panel(accepted(s), 1)
    expect(button(page, '只付利息 ¥10')).toBeTruthy()
    expect(button(page, '赎回重庆 ¥110')).not.toMatch(/\sdisabled/)
    expect(button(await panel(accepted(swap((d) => { d.players[1]!.cash = 50 })), 1), '赎回重庆 ¥110')).toMatch(/\sdisabled/)
    expect(await panel(accepted(s), 0, false)).toContain('等 乙 处理接手的抵押地')
    expect(await html(TradeDialog, { open: true, s, me: 0, names: ['甲', '乙', '丙'], busy: false, first: 1, pick: 39 })).toContain('接手抵押地要付利息：你 ¥20')
  })
  it('费用说明只算抵押地；AI 现金宽裕才当场赎回', () => {
    const s = swap()
    expect(feeText(s, '甲', '乙', bundle({ lots: [19] }), bundle({ lots: [39] }))).toBe('接手抵押地要付利息：甲 ¥20，乙 ¥10')
    expect(feeText(s, '甲', '乙', bundle({ cash: 9 }), bundle({ lots: [1] }))).toBe('')
    const claim = accepted(s)
    expect(explain(claim, 1, { type: 'hold' }).text).toContain('¥10')
    for (const level of ['easy', 'normal', 'hard'] as const) for (const cash of [0, 9, 10, 109, 110, 300, 1500, 5000]) {
      const view = { ...claim, players: claim.players.map((p, i) => (i === 1 ? { ...p, cash } : p)) }
      const action = engine.ai(view, 1, level, () => 0.5)
      expect(why(view, 1, action), `${level} ${cash}`).toBeNull()
      expect(action.type).toBe(level !== 'easy' && cash >= 1500 ? 'redeem' : 'hold')
    }
  })
})

describe('隐藏信息与回合上限', () => {
  it('牌堆只下发剩余张数', () => {
    const s = setup()
    for (const seat of [0, 1, null]) expect(engine.view!(s, seat)).toMatchObject({ piles: [[], []], left: [16, 16] })
  })
  it('旧存档补齐其余牌，持有的出狱卡不归底，普通牌抽后归底', () => {
    const free = CHANCE.findIndex((c) => c.effect.do === 'free')
    const s = roll(setup(2, (d) => { d.piles[0] = []; d.players[1]!.pardons = [0]; own(d, 0, ...LOTS) }), 3, 4).state
    expect(s.left[0]).toBe(15)
    expect(new Set(s.piles[0]).size).toBe(15)
    expect(s.piles[0]).not.toContain(free)
  })
  it('到回合上限按总资产排名', () => {
    let s = setup(2, (d) => { d.phase = 'end'; d.players[1]!.cash = 1600 }, { rounds: 1 })
    s = act(s, 0, { type: 'end' }).state
    s = { ...s, phase: 'end' }
    s = act(s, 1, { type: 'end' }).state
    expect(engine.result(s)).toMatchObject({ winners: [1], scores: [1500, 1600] })
  })
})

describe('AI 自对弈', () => {
  /** 每一步核对：现金流水、房屋数量、资产归属、没有负数 */
  function audit(players: number, seed: number, level: (seat: Seat) => Difficulty, options: Partial<MonopolyOptions> = {}, max = 4000, patch: Patch = () => {}) {
    const rng = rngFrom(seed * 104729)
    let s = engine.init(seats(players), seed, { ...engine.defaultOptions, ...options }, 0)
    patch(s)
    let steps = 0, trades = 0, held = 0, redeemed = 0, estates = 0
    while (!engine.result(s)) {
      expect(++steps).toBeLessThan(max)
      const seat = engine.active(s)[0]!
      const action = engine.ai(engine.view!(s, seat), seat, level(seat), rng)
      const reason = why(s, seat, action)
      if (reason) throw new Error(`${reason} ${JSON.stringify(action)}`)
      if (action.type === 'accept') trades++
      if (action.type === 'hold') held++
      if (action.type === 'redeem' && s.phase === 'claim') redeemed++
      const { state: next, events } = engine.reduce(s, seat, action, { rand: Math.floor(rng() * 2 ** 32), now: 0 })
      if (action.type === 'bankrupt' && events.some((e) => e.type === 'auction')) estates++
      if (next.phase !== 'claim') expect(next.claims ?? []).toEqual([])
      if (next.phase !== 'auction') expect(next.estate ?? []).toEqual([])
      for (const at of next.estate ?? []) expect([next.owner[at], next.houses[at], next.mortgaged[at]]).toEqual([null, 0, false])
      const bank = events.filter((e) => e.type === 'pay').reduce((sum, e) => sum + (e.from === null ? e.amount : 0) - (e.to === null ? e.amount : 0), 0)
      const cash = (x: MonopolyState) => x.players.reduce((sum, p) => sum + p.cash, 0)
      expect(cash(next) - cash(s)).toBe(bank)
      const standing = next.houses.reduce((sum, n) => sum + (n < 5 ? n : 0), 0), hotels = next.houses.filter((n) => n === 5).length
      expect([standing + next.bank.houses, hotels + next.bank.hotels]).toEqual([32, 12])
      for (const [i, p] of next.players.entries()) { expect(p.cash).toBeGreaterThanOrEqual(0); if (p.out) expect(next.owner).not.toContain(i) }
      expect(next.bank.houses).toBeGreaterThanOrEqual(0)
      if (action.type === 'mortgage' || action.type === 'sell') expect(next.debts.length || liquid(next, seat) === liquid(s, seat) || s.phase === 'debt').toBeTruthy()
      s = next
    }
    return { s, trades, steps, held, redeemed, estates }
  }
  it('每种人数 × 三档难度都能打完，契约成立', () => {
    for (const n of [2, 3, 4, 5, 6]) for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      for (const s of playToEnd(engine, n, { seeds: 2, difficulty, maxSteps: 4000 })) expect(s.winners!.every((w) => alive(s).includes(w))).toBe(true)
    }
  })
  it('现金与房屋守恒，混合难度', () => {
    const levels = ['hard', 'normal', 'easy'] as const
    for (let seed = 1; seed <= 10; seed++) audit(2 + (seed % 5), seed, (seat) => levels[seat % 3]!)
  })
  it('不限回合也能结束，关闭拍卖也能玩', () => {
    for (let seed = 1; seed <= 3; seed++) audit(4, seed, () => 'hard', { rounds: 0 }, 20000)
    audit(3, 5, () => 'normal', { auctions: false })
  })
  /** 残局：地已分光、多半抵押、现金见底，专门逼出破产拍卖和接手抵押地 */
  const crunch = (seed: number): Patch => (d) => {
    const rng = rngFrom(seed * 31337), n = d.players.length
    for (const at of LOTS) { d.owner[at] = Math.floor(rng() * n); d.mortgaged[at] = rng() < 0.6 }
    for (const p of d.players) p.cash = Math.floor(rng() * 260)
  }
  it('残局反复破产时也能打完，破产拍卖、付利息、当场赎回都走到', () => {
    const levels = ['hard', 'normal', 'easy'] as const, sum = { held: 0, redeemed: 0, estates: 0 }
    for (let seed = 1; seed <= 60; seed++) {
      const game = audit(2 + (seed % 5), seed, (seat) => levels[(seat + seed) % 3]!, { rounds: seed % 2 ? 0 : 30, auctions: seed % 6 !== 0 }, 20000, crunch(seed))
      sum.held += game.held; sum.redeemed += game.redeemed; sum.estates += game.estates
    }
    expect(sum.held).toBeGreaterThan(50)
    expect(sum.redeemed).toBeGreaterThan(50)
    expect(sum.estates).toBeGreaterThan(4)
  })
  it('随便乱走（只要合法）也不会卡死、扣成负数', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const rng = rngFrom(seed * 6151), n = 2 + (seed % 5), any = <T>(list: T[]) => list[Math.floor(rng() * list.length)]!
      let s = engine.init(seats(n), seed, { rounds: 15, auctions: seed % 4 !== 0 }, 0), steps = 0
      crunch(seed)(s)
      while (!engine.result(s)) {
        expect(++steps).toBeLessThan(20000)
        const seat = engine.active(s)[0]!, to = Math.floor(rng() * n)
        const some = (who: Seat) => bundle({ lots: LOTS.filter((at) => s.owner[at] === who && rng() < 0.3), cash: rng() < 0.3 ? Math.floor(rng() * 80) : 0 })
        const legal = ([
          ...(['roll', 'bail', 'pardon', 'buy', 'decline', 'pass', 'accept', 'reject', 'hold', 'bankrupt', 'end'] as const).map((type) => ({ type })),
          ...(s.auction ? [{ type: 'bid', amount: s.auction.bid + 10 + Math.floor(rng() * 60) }] : []), { type: 'offer', to, give: some(seat), want: some(to) },
          ...(['build', 'sell', 'mortgage', 'redeem'] as const).map((type) => ({ type, at: any(LOTS) })),
          // 筹钱时一定有路可走：把每块地都试一遍
          ...(s.phase === 'debt' ? LOTS.flatMap((at) => [{ type: 'sell', at }, { type: 'mortgage', at }]) : []),
        ] as MonopolyAction[]).filter((action) => !why(s, seat, action))
        expect(legal.length, `种子 ${seed} 第 ${steps} 步 ${s.phase} 无路可走`).toBeGreaterThan(0)
        s = engine.reduce(s, seat, any(legal), { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
        for (const p of s.players) expect(p.cash).toBeGreaterThanOrEqual(0)
        for (const seat of engine.active(s)) expect(s.players[seat]!.out).toBe(false)
      }
    }
  })
  it('hard AI 之间会谈成交易', () => {
    let trades = 0
    for (let seed = 1; seed <= 12; seed++) trades += audit(4, seed, () => 'hard').trades
    expect(trades).toBeGreaterThan(5)
  })
  it('难度分明：hard 大胜 easy，也强于 normal', () => {
    const rate = (a: Difficulty, b: Difficulty, games: number) => {
      let wins = 0
      for (let seed = 1; seed <= games; seed++) {
        const seat = seed % 2
        if (audit(2, seed, (x) => (x === seat ? a : b)).s.winners!.includes(seat)) wins++
      }
      return wins / games
    }
    const [he, hn, ne] = [rate('hard', 'easy', 100), rate('hard', 'normal', 100), rate('normal', 'easy', 100)]
    expect(he).toBeGreaterThan(0.75)
    expect(hn).toBeGreaterThan(0.55)
    expect(ne).toBeGreaterThan(0.6)
  })
  it('四人桌里一个 hard 对三个 easy，胜率远高于均势的 25%', () => {
    let wins = 0
    for (let seed = 1; seed <= 40; seed++) if (audit(4, seed, (x) => (x === seed % 4 ? 'hard' : 'easy')).s.winners!.includes(seed % 4)) wins++
    expect(wins / 40).toBeGreaterThan(0.7)
  })
  it('单步思考足够快', () => {
    const { s } = audit(6, 3, () => 'hard')
    const t = performance.now()
    engine.ai({ ...s, phase: 'end', turn: alive(s)[0]! }, alive(s)[0]!, 'hard', () => 0.9)
    expect(performance.now() - t).toBeLessThan(200)
    expect(netWorth(s, alive(s)[0]!)).toBeGreaterThan(0)
  })
})
