// @vitest-environment jsdom
/** 板块与骰子类的三条新房规：多米诺王国「王国考题」、拉斯维加斯「大骰子」、车票之旅「环球旅客」。都默认关闭。 */
import { describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowReactive, type Component } from 'vue'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, GameEngine } from '../../src/games/core/types'
import { DOMINOES, TERRAINS, type Terrain } from '../../src/games/kingdomino/data'
import { engine as kd } from '../../src/games/kingdomino/engine'
import { bestGain, explain as kdExplain, gainOf } from '../../src/games/kingdomino/explain'
import kingdomino from '../../src/games/kingdomino/index'
import { cellsOf, gridOf, QUEST_IDS, questName, questText, spotsFor, tally, type KdOptions, type KdState, type Kingdom, type Laid, type Quest, type QuestId } from '../../src/games/kingdomino/rules'
import KdView from '../../src/games/kingdomino/View.vue'
import { engine as lv } from '../../src/games/lasvegas/engine'
import { explain as lvExplain, outlook } from '../../src/games/lasvegas/explain'
import lasvegas from '../../src/games/lasvegas/index'
import { cash, force, handLeft, rolled, settleCasino, sum, type LvAction, type LvState } from '../../src/games/lasvegas/rules'
import LvView from '../../src/games/lasvegas/View.vue'
import { GLOBE_BONUS, LONGEST_BONUS, TICKETS, ticketLabel, TRACKS } from '../../src/games/ticket/data'
import { engine as tk } from '../../src/games/ticket/engine'
import { explain as tkExplain } from '../../src/games/ticket/explain'
import ticket from '../../src/games/ticket/index'
import { ownedBy, type RailState } from '../../src/games/ticket/rules'
import TkView from '../../src/games/ticket/View.vue'
import { playToEnd, seats, start } from './helpers'

vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
const LEVELS: Difficulty[] = ['easy', 'normal', 'hard'], CTX = { rand: 1, now: 0 }
/* eslint-disable @typescript-eslint/no-explicit-any */
/** 把界面摆出来看一眼 */
async function mount(view: Component, state: any, over: object = {}) {
  const session = shallowReactive({ mode: 'local', state, players: state.players?.map?.((_: unknown, seat: number) => seat) ?? [], mySeat: 0, active: [0], isMyTurn: true, busy: false, result: null, dispatch() {}, onEvents: () => () => {}, ...over })
  const box = document.body.appendChild(document.createElement('div')), app = createApp({ render: () => h(view, { session: session as never, conn: null }) })
  app.config.warnHandler = (message) => { throw new Error(message) }
  app.mount(box)
  await nextTick()
  return { box, close: () => { app.unmount(); box.remove() } }
}
const people = (n: number) => Array.from({ length: n }, (_, seat) => ({ seat, id: `p${seat}`, name: `玩家${seat}`, kind: 'human', connected: true, avatar: null }))
/** 开关收到什么怪值都只当成开或关；旧存档没有这个字段时当作关闭，还能一路打完 */
function tolerant(engine: GameEngine<any, any, any>, key: string, n: number) {
  expect((engine.defaultOptions as any)[key]).toBe(false)
  for (const v of [undefined, null, 0, '', 'x', [], {}, NaN]) {
    const s = engine.init(seats(n), 3, { ...engine.defaultOptions, [key]: v }, 0)
    expect(JSON.stringify(s)).not.toMatch(/undefined/)
    expect(JSON.parse(JSON.stringify(s))).toEqual(s)
  }
  let { [key]: _, ...old } = engine.init(seats(n), 3, engine.defaultOptions, 0)
  const rng = rngFrom(8)
  while (!engine.result(old)) { const seat = engine.active(old)[0]!; old = engine.reduce(old, seat, engine.ai(engine.view!(old, seat), seat, 'normal', rng), { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state }
  expect(engine.result(old)!.winners.length).toBeGreaterThan(0)
}

describe('多米诺王国：王国考题', () => {
  const land = (...tiles: Array<[id: number, row: number, col: number, turn: number]>): Kingdom => ({ tiles: tiles.map(([id, row, col, turn]): Laid => ({ id, row, col, turn })), dropped: [] })
  const q = (id: QuestId, terrain: Terrain | null = null): Quest => ({ id, terrain })
  const score = (k: Kingdom, quest: Quest, size = 5) => tally(k, { size, middle: false, harmony: false, quests: [quest] }).quests[0]!
  const open = (n: number, options: Partial<KdOptions> = {}, seed = 1) => start(kd, n, { quests: true, ...options }, seed).state
  /** 5×5 填满，城堡在中心：24 格分成 12 块；cells 指定哪几格要什么地形，其余随便 */
  const FULL: Array<[number, number, number]> = [[-2, -2, 0], [-2, 0, 0], [-2, 2, 1], [-1, -2, 0], [-1, 0, 0], [0, -2, 0], [0, 1, 0], [1, -2, 0], [1, 0, 0], [1, 2, 1], [2, -2, 0], [2, 0, 0]]
  const full = land(...FULL.map(([r, c, t], i): [number, number, number, number] => [i + 1, r, c, t]))

  it('抽两条不同的题，同种子一样；近郊和四角带地形；不影响牌序；原来的居中、圆满不再单独生效', () => {
    const seen = new Set<string>(), kinds = new Set<Terrain | null>()
    for (let seed = 1; seed <= 200; seed++) {
      const s = open(3, {}, seed), off = start(kd, 3, {}, seed).state
      expect(s.quests).toHaveLength(2)
      expect(s.quests![0]!.id).not.toBe(s.quests![1]!.id)
      for (const x of s.quests!) { seen.add(x.id); if (x.id === 'near' || x.id === 'corners') { expect(TERRAINS[x.terrain!]).toBeTruthy(); kinds.add(x.terrain) } else expect(x.terrain).toBeNull() }
      expect([s.middle, s.harmony, off.middle, off.harmony, off.quests]).toEqual([false, false, true, true, []])
      expect([s.deck, s.opening, s.next]).toEqual([off.deck, off.opening, off.next])
      expect(open(3, {}, seed)).toEqual(s)
    }
    expect([seen.size, kinds.size]).toEqual([QUEST_IDS.length, 6])
  })
  it('近郊：城堡周围 8 格，斜着的也算，每格指定地形 +5，远处的不算', () => {
    // 1 号双麦田贴着城堡右边：只有挨着的那格算；2 号斜着压在左上角
    expect(score(land([1, 0, 1, 0]), q('near', 0))).toEqual({ points: 5, cells: [[0, 1]] })
    expect(score(land([1, 0, 1, 0], [2, -1, -1, 0]), q('near', 0)).points).toBe(15)
    expect(score(land([1, 0, 1, 0]), q('near', 1)).points).toBe(0)
  })
  it('四角：宽高铺满才算，每角指定地形 +5', () => {
    const at = (k: Kingdom, r: number, c: number) => { const g = gridOf(k, 5); return g.kind[(r + 5) * g.n + c + 5] }
    const corners = [[-2, -2], [-2, 2], [2, -2], [2, 2]].map(([r, c]) => at(full, r!, c!))
    for (const terrain of [0, 1, 2, 3, 4, 5] as Terrain[]) expect(score(full, q('corners', terrain)).points).toBe(5 * corners.filter((k) => k === terrain).length)
    expect(new Set(corners).size).toBeGreaterThan(1)
    // 横着铺了 5 格、竖着只有 3 格：角还没定下来
    expect(score(land([1, 0, 1, 0], [2, 0, -2, 0], [7, 1, 2, 1]), q('corners', 0)).points).toBe(0)
  })
  it('偏安一角：城堡在 5×5 的角上 +20，在边上、或没铺满都不算', () => {
    const corner = land([1, 0, 1, 0], [2, 0, 3, 0], [3, 1, 0, 1], [4, 3, 0, 1])
    expect(score(corner, q('corner'))).toEqual({ points: 20, cells: [[0, 0]] })
    expect(score(land([1, 0, 1, 0], [2, 0, 3, 0], [3, 1, 0, 1]), q('corner')).points).toBe(0)
    expect(score(full, q('corner')).points).toBe(0)
    // 城堡在上边中间：不是角
    expect(score(land([1, 0, 1, 0], [2, 0, -2, 0], [3, 1, 0, 1], [4, 3, 0, 1]), q('corner')).points).toBe(0)
    // 7×7 里只铺到 5 格不算
    expect(score(corner, q('corner'), 7).points).toBe(0)
  })
  it('居中 +10、圆满 +5：和原来两个开关的判断一致，只算一份', () => {
    const t = tally(full, { size: 5, middle: false, harmony: false, quests: [q('middle'), q('full')] }), old = tally(full, { size: 5, middle: true, harmony: true })
    expect([t.quests.map((x) => x.points), t.middle, t.harmony, t.total]).toEqual([[10, 5], 0, 0, old.total])
    expect(score({ tiles: full.tiles.slice(0, 11), dropped: [12] }, q('full')).points).toBe(0)
  })
  it('荒芜之王：麦林湖草里 5 格以上、没有皇冠的领地每片 +10；沼泽和矿山不算，4 格不算', () => {
    const wheat = (n: number) => land(...([[1, 0, 1, 0], [2, 0, 3, 0], [13, 1, 1, 0]] as Array<[number, number, number, number]>).slice(0, n))
    expect(score(wheat(2), q('bleak')).points).toBe(0)
    expect(score(wheat(3), q('bleak'))).toMatchObject({ points: 10, cells: expect.arrayContaining([[0, 1], [0, 4], [1, 1]]) })
    // 有了皇冠就不荒芜
    expect(score(land([1, 0, 1, 0], [2, 0, 3, 0], [19, 1, 1, 0]), q('bleak')).points).toBe(0)
    // 矿山连成 5 格也没有这一项
    expect(TERRAINS.slice(0, 4)).toEqual(['麦田', '森林', '湖泊', '草地'])
  })
  it('给荒芜之地添了皇冠会丢分：预览、解说如实写减少', () => {
    const s: KdState = { ...open(2), quests: [q('bleak'), q('corner')], round: 2, row: [{ id: 19, seat: 0 }, ...[45, 46, 47].map((id) => ({ id, seat: 1 }))], next: [], step: 0, stage: 'place', kingdoms: [land([1, 0, 1, 0], [2, 0, 3, 0], [13, 1, 1, 0]), land()] }
    const spot = spotsFor(gridOf(s.kingdoms[0]!, 5), 19).find((x) => x.cells.some(([r, c]) => r === 1 && c === 3) && gainOf(s, s.kingdoms[0]!, 19, x).points < 0)!
    const gain = gainOf(s, s.kingdoms[0]!, 19, spot)
    expect(gain.points).toBeLessThan(0)
    expect(gain.notes.join()).toContain('考题「荒芜之王」−10')
    const e = kdExplain(s, 0, { type: 'place', row: spot.row, col: spot.col, turn: spot.turn })
    expect(e.text).toContain(`少 ${-gain.points} 分`)
    expect(e.text + e.why).not.toMatch(/多得 -|undefined|NaN/)
    expect(bestGain(s, s.kingdoms[0]!, 19)).toBeGreaterThan(gain.points)
  })
  it('题目说人话：六种题都有名字和说明，大王国写 7×7', () => {
    for (const id of QUEST_IDS) { const x = q(id, id === 'near' || id === 'corners' ? 2 : null); expect(questName(x).length).toBeGreaterThan(1); expect(questText(x, 5)).toMatch(/加 (5|10|20) 分/); expect(questText(x, 5)).not.toMatch(/undefined|null/) }
    expect(questText(q('corner'), 7)).toContain('7×7')
    for (const id of QUEST_IDS) expect(kingdomino.rules.find((r) => r.title.includes('王国考题'))!.items.join()).toContain({ near: '近郊', corners: '四角', corner: '偏安一角', middle: '居中', full: '圆满', bleak: '荒芜之王' }[id])
  })
  it('各人数、三档 AI、大王国都能打完；明细相加等于总分，两条考题各占一行', () => {
    for (const n of [2, 3, 4]) for (const level of LEVELS) for (const grand of n === 2 ? [false, true] : [false]) for (const s of playToEnd(kd, n, { seeds: level === 'hard' ? 2 : 4, seedFrom: n * 7, difficulty: level, options: { quests: true, grand } })) {
      const rows = kingdomino.summarize(s).breakdown!.filter((r) => !r.plain)
      expect(rows.map((r) => r.label)).toEqual([...TERRAINS, ...s.quests!.map(questName)])
      expect(kd.result(s)!.scores).toEqual(s.kingdoms.map((_, i) => sum(rows.map((r) => r.values[i]!))))
    }
  })
  /** 单独考某一条题，看高档 AI 挣到的平均分 */
  const earned = (level: Difficulty, quest: Quest) => {
    let got = 0
    for (let seed = 1; seed <= 12; seed++) {
      const rng = rngFrom(seed * 97)
      let s: KdState = { ...open(2, {}, 400 + seed), quests: [quest] }
      while (!kd.result(s)) { const seat = kd.active(s)[0]!; s = kd.reduce(s, seat, kd.ai(kd.view!(s, seat), seat, level, rng), CTX).state }
      got += s.kingdoms.reduce((n, k) => n + tally(k, s).quests[0]!.points, 0) / 24
    }
    return got
  }
  it('AI 会冲着考题去：大师和普通都比轻松挣得多', () => {
    for (const [quest, floor] of [[q('corner'), 12], [q('near', 0), 10], [q('middle'), 5]] as const) {
      const [easy, normal, hard] = LEVELS.map((l) => earned(l, quest)) as [number, number, number]
      expect(hard, questName(quest)).toBeGreaterThan(floor)
      expect(hard, questName(quest)).toBeGreaterThan(easy)
      expect(normal, questName(quest)).toBeGreaterThan(easy)
    }
  })
  it('旧存档、怪选项；大师单步够快', () => {
    tolerant(kd, 'quests', 2)
    let s = open(2, { grand: true }, 8), slow = 0
    while (!kd.result(s)) { const seat = kd.active(s)[0]!, view = kd.view!(s, seat), t = performance.now(), a = kd.ai(view, seat, 'hard', rngFrom(2)); slow = Math.max(slow, performance.now() - t); s = kd.reduce(s, seat, a, CTX).state }
    expect(slow).toBeLessThan(1000)
  })
  it('界面：两道题并进得分明细，点一下能看说明；没开时明细和原来一样', async () => {
    const s = open(2, {}, 5), on = await mount(KdView, { ...s, opening: [0, 1, 1, 0] }, { players: people(2) })
    const cells = [...on.box.querySelectorAll('.book li')]
    expect(cells).toHaveLength(8)
    const exams = cells.filter((c) => c.hasAttribute('data-tip-tap'))
    expect(exams.map((c) => c.getAttribute('data-tip')!.split('|')[0])).toEqual(s.quests!.map(questName))
    for (const [i, c] of exams.entries()) expect(c.getAttribute('data-tip')).toContain(questText(s.quests![i]!, 5))
    expect(on.box.querySelector('.tray p')!.textContent).toContain('考题')
    on.close()
    const off = await mount(KdView, start(kd, 2, {}, 5).state, { players: people(2) })
    expect([...off.box.querySelectorAll('.book li')].map((c) => c.getAttribute('data-tip')!.split('|')[0])).toEqual([...TERRAINS, '居中', '圆满'])
    expect(off.box.querySelectorAll('[data-tip-tap]')).toHaveLength(0)
    off.close()
  })
  it('考题里没有秘密：每个座位和观战者看到的都一样', () => {
    const s = open(3, {}, 6)
    for (const seat of [0, 1, 2, null]) expect(kd.view!(s, seat).quests).toEqual(s.quests)
    expect(DOMINOES).toHaveLength(48)
    expect(cellsOf({ row: 0, col: 1, turn: 0 })).toEqual([[0, 1], [0, 2]])
  })
})

describe('拉斯维加斯：大骰子', () => {
  const ON = { big: true }
  const go = (s: LvState, action: LvAction, rand = 1) => { expect(lv.validate(s, s.turn, action, { rand, now: 0 })).toBeNull(); return lv.reduce(s, s.turn, action, { rand, now: 0 }) }
  /** 摆一个局面：只有写到的赌场有钱 */
  function table(n: number, casinos: Record<number, { bills: number[]; dice: number[]; big?: number[] }>, patch: Partial<LvState> = {}, options = {}): LvState {
    const s = structuredClone(start(lv, n, { ...ON, ...options }).state)
    s.casinos = s.casinos.map((_, i) => ({ bills: [], dice: Array<number>(n + 1).fill(0), big: [], ...casinos[i + 1] }))
    return { ...s, ...patch }
  }
  it('开局每人 8 颗里有 1 颗大的，搅局骰没有；关掉时手牌和赌场都没有多出来的字段', () => {
    const s = start(lv, 2, ON).state
    expect(s.hands).toEqual(Array(2).fill({ own: 8, neutral: 4, big: true }))
    expect(s.casinos.every((c) => c.big!.length === 0)).toBe(true)
    const off = start(lv, 2).state
    expect(off.hands).toEqual(Array(2).fill({ own: 8, neutral: 4 }))
    expect(off.casinos.every((c) => !('big' in c))).toBe(true)
  })
  it('大骰子和其他骰子一起掷，点数另记；开不开都是同一把骰子', () => {
    const s = start(lv, 2, ON).state, off = start(lv, 2).state
    for (let rand = 1; rand < 20; rand++) {
      const a = go(s, { type: 'roll' }, rand), b = go(off, { type: 'roll' }, rand)
      expect(a.state.roll).toEqual({ ...b.state.roll!, big: b.state.roll!.own[0] })
      expect(a.events[0]).toMatchObject({ type: 'roll', big: a.state.roll!.own[0] })
      for (let face = 1; face <= 6; face++) expect(rolled(a.state, face)).toEqual({ ...rolled(b.state, face), ...(face === a.state.roll!.big ? { big: true } : {}) })
    }
  })
  it('选中的点数里有大骰子就一起押：赌场按 2 颗记，手上只少实际的颗数；没选到就留在手上', () => {
    const s = table(2, {}, { turn: 0, phase: 'place', roll: { own: [5, 5, 3, 1, 1, 1, 6, 5], neutral: [3, 5, 5, 5], big: 5 } })
    const a = go(s, { type: 'place', face: 5 })
    expect(a.state.casinos[4]).toMatchObject({ dice: [4, 0, 3], big: [0] })
    expect(a.state.hands[0]).toEqual({ own: 5, neutral: 1, big: false })
    expect([handLeft(a.state.hands[0]!), force(a.state.hands[0]!)]).toEqual([6, 5])
    expect(a.events[0]).toEqual({ type: 'place', seat: 0, face: 5, own: 3, neutral: 3, big: true })
    const b = go(s, { type: 'place', face: 1 })
    expect(b.state.casinos[0]).toMatchObject({ dice: [3, 0, 0], big: [] })
    expect(b.state.hands[0]).toEqual({ own: 5, neutral: 4, big: true })
    // 用掉以后再掷，就没有大的了
    const again = go({ ...a.state, turn: 0 }, { type: 'roll' }).state
    expect([again.roll!.own.length, 'big' in again.roll!]).toEqual([5, false])
  })
  it('比数量按 2 颗：1 颗大的压过别人 1 颗，和别人 2 颗抵消，也能和搅局骰抵消', () => {
    const last = (dice: number[], neutral = 0) => {
      const s = table(2, { 6: { bills: [9, 2], dice } }, { turn: 0, phase: 'place', round: 4, roll: { own: [6], neutral: Array(neutral).fill(6), big: 6 }, wallets: [[], []] })
      s.hands = [{ own: 1, neutral, big: true }, { own: 0, neutral: 0, big: false }]
      return go(s, { type: 'place', face: 6 }).state
    }
    expect(last([0, 1, 0]).wallets).toEqual([[9], [2]])
    expect(last([0, 2, 0])).toMatchObject({ wallets: [[], []], last: { casinos: expect.arrayContaining([expect.objectContaining({ dice: [2, 2, 0], tied: [0, 1], big: [0] })]) } })
    // 大骰子 2 颗对搅局骰 2 颗抵消，1 颗的对手拿走 9 万
    expect(last([0, 1, 1], 1).wallets).toEqual([[], [9]])
    expect(settleCasino({ bills: [5], dice: [2, 1, 0], big: [0] })).toEqual({ bills: [5], dice: [2, 1, 0], big: [0], tied: [], pays: [{ party: 0, bill: 5 }], back: [] })
  })
  it('花筹码跳过：掷出来的大骰子原样收回，之后还在', () => {
    const s = go(start(lv, 3, ON).state, { type: 'roll' }).state, seat = s.turn, passed = go(s, { type: 'pass' }).state
    expect([passed.hands[seat], passed.roll, passed.chips[seat]]).toEqual([{ own: 8, neutral: 2, big: true }, null, 1])
  })
  it('说明把话讲清楚：连大骰子算几颗、和谁都算几颗', () => {
    const s = table(2, { 4: { bills: [9], dice: [0, 3, 0] }, 2: { bills: [8], dice: [0, 1, 0] } }, { turn: 0, phase: 'place', roll: { own: [4, 4, 2], neutral: [], big: 4 } })
    s.hands[0] = { own: 3, neutral: 0, big: true }
    expect(outlook(s, 0, 4)).toContain('都算 3 颗，抵消')
    expect(lvExplain(s, 0, { type: 'place', face: 4 }).text).toContain('2 颗 4 点（有大骰子，多算 1 颗）')
    s.casinos[3]!.dice[1] = 2
    expect(outlook(s, 0, 4)).toContain('连大骰子算 3 颗')
  })
  it('和搅局骰、筹码两条房规随便组合，2–5 人三档 AI 都能打完：颗数守恒，每轮每人最多押出一颗大的', () => {
    for (const n of [2, 3, 4, 5]) for (const level of LEVELS) for (const extra of [{}, { neutral: false }, { chips: false }]) for (const s of playToEnd(lv, n, {
      seeds: 1, seedFrom: n, difficulty: level, options: { ...ON, ...extra },
      check: (x) => {
        if (x.phase === 'over') return
        for (let seat = 0; seat < n; seat++) {
          const out = x.casinos.reduce((m, c) => m + c.dice[seat]!, 0), used = x.casinos.filter((c) => c.big!.includes(seat)).length
          expect(used).toBe(x.hands[seat]!.big ? 0 : 1)
          expect(out - used + x.hands[seat]!.own).toBe(8)
        }
        expect(sum(x.casinos.map((c) => c.dice[n]!)) + sum(x.hands.map((h) => h.neutral))).toBe(x.neutral * n)
      },
    })) {
      const rows = lasvegas.summarize(s).breakdown!.filter((r) => !r.plain)
      expect(s.wallets.map((_, i) => sum(rows.map((r) => r.values[i]!)))).toEqual(s.wallets.map((_, i) => cash(s, i)))
    }
  })
  it('AI 懂大骰子顶两颗：能用它凑平领先者就去凑；大师强于普通、普通强于轻松，单步够快', () => {
    // 一颗大的正好和对手的 2 颗抵消；要是当成 1 颗，押过去只是白送
    const s = table(2, { 1: { bills: [1], dice: [3, 5, 0] }, 6: { bills: [9], dice: [0, 2, 0] } }, { turn: 0, phase: 'place', round: 4, roll: { own: [6, 1], neutral: [], big: 6 } })
    s.hands = [{ own: 2, neutral: 0, big: true }, { own: 0, neutral: 0, big: false }]
    for (const level of ['normal', 'hard'] as const) expect(lv.ai(lv.view!(s, 0), 0, level, rngFrom(3))).toEqual({ type: 'place', face: 6 })
    let slow = 0
    const rate = (strong: Difficulty, weak: Difficulty, games: number) => {
      let won = 0
      for (let g = 0; g < games; g++) {
        const rng = rngFrom(g * 97 + 13), me = g % 2
        let x = start(lv, 2, ON, g + 1).state
        while (!lv.result(x)) { const t = performance.now(), a = lv.ai(lv.view!(x, x.turn), x.turn, x.turn === me ? strong : weak, rng); slow = Math.max(slow, performance.now() - t); x = lv.reduce(x, x.turn, a, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state }
        const { winners } = lv.result(x)!
        if (winners.includes(me)) won += 1 / winners.length
      }
      return won / games
    }
    expect(rate('normal', 'easy', 60)).toBeGreaterThan(0.75)
    expect(rate('hard', 'normal', 20)).toBeGreaterThan(0.6)
    expect(slow).toBeLessThan(1000)
  })
  it('旧存档和怪选项', () => tolerant(lv, 'big', 3))
  it('界面：托盘、赌场和钱包里那颗都镶了金边；没开时一颗都没有', async () => {
    const s = table(2, { 4: { bills: [9], dice: [3, 2, 0], big: [0] } }, { turn: 0, phase: 'roll' })
    s.hands = [{ own: 6, neutral: 0, big: false }, { own: 6, neutral: 0, big: true }]
    const a = await mount(LvView, s, { players: people(2) })
    // 我的 3 是一大一小，只画两颗；对手的 2 是两颗小的
    const pit = [...a.box.querySelectorAll('[data-casino="4"] .party')]
    expect(pit.map((p) => [p.querySelectorAll('.flat-die').length, p.querySelectorAll('.flat-die.big').length, p.querySelector('b')!.textContent])).toEqual([[2, 1, '3'], [2, 0, '2']])
    expect(a.box.querySelector('[data-casino="4"]')!.getAttribute('data-tip')).toContain('大骰子算 2 颗')
    expect([...a.box.querySelectorAll('.wallet')].map((w) => w.querySelectorAll('.flat-die.big').length)).toEqual([0, 1])
    a.close()
    const b = await mount(LvView, { ...start(lv, 2, ON).state, turn: 0 }, { players: people(2) })
    expect(b.box.querySelectorAll('.waiting .tumble.big')).toHaveLength(1)
    b.close()
    const c = await mount(LvView, { ...start(lv, 2).state, turn: 0 }, { players: people(2) })
    expect(c.box.querySelectorAll('.big')).toHaveLength(0)
    c.close()
  })
})

describe('车票之旅：环球旅客', () => {
  type Draft = Omit<RailState, 'players'> & { players: Array<RailState['players'][number]> }
  /** 差最后一步的局面：各人的线路和车票都摆好，0 号跳不了，摸两张就结束 */
  function closing(owned: number[][], fares: number[][], options = { globe: true }): RailState {
    const s = structuredClone(start(tk, owned.length, options).state) as Draft
    s.phase = 'turn'; s.turn = 0; s.lastTurns = 1; s.lastBy = 0
    s.players.forEach((p, i) => { p.offer = null; p.offerCount = 0; p.tickets = fares[i]!; p.ticketCount = fares[i]!.length })
    owned.forEach((list, seat) => list.forEach((t) => { s.owner[t] = seat }))
    let now = s as RailState
    for (let i = 0; i < 2; i++) now = tk.reduce(now, 0, { type: 'deck' }, CTX).state
    expect(now.phase).toBe('over')
    return now
  }
  /** 连上这张票的一条路，一段不少 */
  const route = (id: number) => { const { a, b } = TICKETS[id]!; const from = new Map<number, number[]>([[a, []]]); for (const c of from.keys()) for (const t of TRACKS) if (t.a === c || t.b === c) { const to = t.a === c ? t.b : t.a; if (!from.has(to)) from.set(to, [...from.get(c)!, t.id]) } return from.get(b)! }
  const [one, two, three] = TICKETS.filter((t) => !t.long).map((t) => t.id) as [number, number, number]
  it('完成张数最多的加 15，计入总分；只比张数，不比票面分', () => {
    const s = closing([[...new Set([...route(one), ...route(two)])], []], [[one, two], [three]])
    expect(s.tally!.map((t) => [t.made.length, t.globe])).toEqual([[2, GLOBE_BONUS], [0, 0]])
    s.tally!.forEach((t) => expect(t.total).toBe(t.rail + t.gained + t.lost + t.bonus + t.globe!))
    expect(tk.result(s)!.scores).toEqual(s.tally!.map((t) => t.total))
  })
  it('并列都得；全场一张都没完成就不发', () => {
    // 找一张和 one 的路线完全不重合的票，两个人各完成一张
    const track = route(one), rival = TICKETS.find((t) => !t.long && !route(t.id).some((x) => track.includes(x)))!.id
    expect(closing([track, route(rival)], [[one], [rival]]).tally!.map((t) => t.globe)).toEqual([15, 15])
    expect(closing([track, route(rival), []], [[one], [rival], [two]]).tally!.map((t) => t.globe)).toEqual([15, 15, 0])
    expect(closing([[], []], [[one], [two]]).tally!.map((t) => t.globe)).toEqual([0, 0])
    expect(closing([[], []], [[], []]).tally!.map((t) => t.globe)).toEqual([0, 0])
  })
  it('没开时计分里没有这一项，明细也不多一行', () => {
    const s = closing([route(one), []], [[one], [two]], { globe: false })
    expect(s.tally!.every((t) => !('globe' in t))).toBe(true)
    expect(ticket.summarize(s).breakdown.map((r) => r.label)).not.toContain('环球旅客')
    expect(s.tally![0]!.total).toBe(s.tally![0]!.gained + LONGEST_BONUS)
  })
  it('2–5 人三档 AI 都能打完：加分给对了人，明细相加等于总分', () => {
    let shared = 0
    for (const n of [2, 3, 4, 5]) for (const level of LEVELS) for (const s of playToEnd(tk, n, { seeds: 2, seedFrom: n * 10, difficulty: level, maxSteps: 700, options: { globe: true, trains: 20 } })) {
      const most = Math.max(...s.tally!.map((t) => t.made.length))
      expect(s.tally!.map((t) => t.globe)).toEqual(s.tally!.map((t) => (most && t.made.length === most ? 15 : 0)))
      if (s.tally!.filter((t) => t.globe).length > 1) shared++
      const rows = ticket.summarize(s).breakdown.filter((r) => !r.plain)
      expect(rows.map((r) => r.label)).toContain('环球旅客')
      expect(tk.result(s)!.scores).toEqual(s.players.map((_, i) => sum(rows.map((r) => r.values[i]!))))
    }
    // 并列的情形真的出现过
    expect(shared).toBeGreaterThan(0)
  })
  it('大师再抽一单的门槛低一点：同一个局面，开了才抽的有，反过来的没有；单步够快', () => {
    let more = 0, less = 0, slow = 0
    for (let k = 0; k < 90; k++) {
      // 手上的票已经做完，剩的车厢、手牌各不相同
      const id = TICKETS[k % 30]!.id, base = structuredClone(start(tk, 2, { globe: true }, k + 1).state) as Draft, track = route(id), me = base.players[0]!
      base.phase = 'turn'; base.turn = 0
      base.players.forEach((p) => { p.offer = null; p.offerCount = 0 })
      Object.assign(me, { tickets: [id], ticketCount: 1, trains: 5 + (k % 22) })
      track.forEach((t) => { base.owner[t] = 0 })
      const [on, off] = [true, false].map((globe) => { const t = performance.now(), a = tk.ai(tk.view!({ ...base, globe }, 0), 0, 'hard', rngFrom(k)); slow = Math.max(slow, performance.now() - t); return a.type === 'tickets' })
      if (on && !off) more++
      if (off && !on) less++
    }
    expect(more).toBeGreaterThan(0)
    expect(less).toBe(0)
    expect(slow).toBeLessThan(1000)
  })
  it('旧存档和怪选项', () => tolerant(tk, 'globe', 2))
  it('中途不会提前说谁完成得多：别人的完成张数不在画面里', () => {
    const s = start(tk, 3, { globe: true }).state
    for (const seat of [0, 1, 2, null]) { const v = tk.view!(s, seat); expect(v.globe).toBe(true); expect(v.tally).toBeNull(); v.players.forEach((p, i) => { if (i !== seat) expect([p.tickets, p.offer]).toEqual([null, null]) }) }
    expect(ownedBy(s, 0)).toEqual([])
  })
  it('界面：终局明细多一项环球旅客；没开时没有', async () => {
    for (const globe of [true, false]) {
      const s = closing([route(one), []], [[one], [two]], { globe }), a = await mount(TkView, s, { players: people(2), isMyTurn: false, active: [], result: tk.result(s) })
      const text = a.box.querySelector('.finale')!.textContent!
      if (globe) { expect(text).toContain('环球旅客'); expect(text).toContain('+15') } else expect(text).not.toContain('环球旅客')
      a.close()
    }
  })
  it('复盘选了别人的视角：留了哪几张票不说名字、不说分值', () => {
    const s = start(tk, 3, {}, 4).state, tickets = s.players[1]!.offer!.slice(0, 2)
    const open = tkExplain(s, 1, { type: 'keep', tickets }), hidden = tkExplain(tk.view!(s, 0), 1, { type: 'keep', tickets }, 0)
    expect(open.text).toContain(ticketLabel(tickets[0]!))
    expect(hidden.text).toBe('留下 2 张车票')
    expect(hidden.why).toContain('退回 1 张')
    for (const t of tickets) expect(JSON.stringify(hidden)).not.toContain(ticketLabel(t))
    expect(JSON.stringify(hidden)).not.toMatch(/data-offer|分|undefined|null/)
    expect(hidden).toEqual(tkExplain(tk.view!(s, 0), 1, { type: 'keep', tickets: s.players[1]!.offer!.slice(1) }, 0))
    // 公开的动作照常说
    expect(tkExplain(tk.view!({ ...s, phase: 'turn' }, 0), 1, { type: 'take', slot: 0 }, 0).text).toContain('明牌')
  })
})
