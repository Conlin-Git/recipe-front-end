import { describe, expect, it } from 'vitest'
import type { ActionContext, GameEngine, Seat } from '../../src/games/core/types'
import { drawerOf, engine as draw, type DrawState } from '../../src/games/draw/engine'
import { engine as soup, needed } from '../../src/games/soup/engine'
import { engine as typing } from '../../src/games/typing/engine'
import { buildText, speedOf } from '../../src/games/typing/texts'
import { engine as undercover, speaker, type UndercoverState } from '../../src/games/undercover/engine'
import { engine as wheel } from '../../src/games/wheel/engine'

const T0 = 1_700_000_000_000
const seats = (n: number) => Array.from({ length: n }, (_, seat) => ({ seat, name: `P${seat}`, kind: 'human' as const }))
/** 校验后执行：动作必须合法、不改入参、结果可 JSON 往返 */
function step<S, A>(engine: GameEngine<S, A, never>, state: S, seat: Seat, action: A, ctx: ActionContext): S {
  expect(engine.validate(state, seat, action, ctx)).toBeNull()
  const before = JSON.stringify(state)
  const next = engine.reduce(state, seat, action, ctx).state
  expect(JSON.stringify(state)).toBe(before)
  expect(JSON.parse(JSON.stringify(next))).toEqual(next)
  return next
}
const at = (now: number, rand = 7) => ({ now, rand })

describe('你画我猜', () => {
  const start = (n = 3) => draw.init(seats(n), 42, { rounds: 1, seconds: 80 }, T0)
  const begin = (s: DrawState) => step(draw, s, drawerOf(s), { type: 'choose', index: 1 }, at(T0 + 1000))

  it('只有画手看得到候选词和答案', () => {
    const s0 = start()
    expect(draw.view!(s0, 1).choices).toEqual([])
    const s = begin(s0)
    const word = s.word!.text
    for (const seat of [1, 2, null]) expect(JSON.stringify(draw.view!(s, seat))).not.toContain(word)
    expect(draw.view!(s, 0).word!.text).toBe(word)
  })
  it('猜中计分：越早越高，第一个有加成，全部猜中立即揭晓', () => {
    let s = begin(start())
    const word = s.word!.text
    s = step(draw, s, 1, { type: 'guess', text: ` ${word}！` }, at(T0 + 2000))
    expect(s.solved).toEqual([1])
    expect(JSON.stringify(draw.view!(s, 2))).not.toContain(word)
    s = step(draw, s, 2, { type: 'guess', text: word }, at(T0 + 60_000))
    expect(s.phase).toBe('reveal')
    expect(s.scores[1]!).toBeGreaterThan(s.scores[2]!)
    expect(s.scores[0]).toBe(8)
  })
  it('猜错只有本人和画手知道「很接近」', () => {
    let s = begin(start())
    const word = [...s.word!.text]
    word[word.length - 1] = '囧'
    s = step(draw, s, 1, { type: 'guess', text: word.join('') }, at(T0 + 2000))
    const close = [0, 1, 2].map((seat) => draw.view!(s, seat).lines[0]!.close)
    expect(close[2]).toBe(false)
    if (word.length > 1) expect(close[1]).toBe(true)
  })
  it('画手不能猜、猜中的人不能再猜、时间没到不能推进', () => {
    const s = begin(start())
    expect(draw.validate(s, 0, { type: 'guess', text: 'x' }, at(T0 + 2000))).toBeTruthy()
    expect(draw.validate(s, 1, { type: 'time' }, at(T0 + 2000))).toBeTruthy()
    expect(draw.validate(s, 1, { type: 'nope' } as never, at(T0))).toBeTruthy()
    expect(draw.validate(s, 1, { type: 'guess', text: { evil: 1 } } as never, at(T0))).toBeTruthy()
  })
  it('只靠超时也能走完整局：提示、揭晓、换人、结束', () => {
    let s = start(4), n = 0
    while (!draw.result(s) && n++ < 200) { const d = draw.deadline!(s)!; s = step(draw, s, d.seat, d.action, at(d.at + 100, n * 7919)) }
    expect(draw.result(s)).toBeTruthy()
    expect(s.history).toHaveLength(4)
    expect(new Set(s.history.map((h) => h.word)).size).toBe(4)
  })
  it('其他人都托管时不会一直等', () => {
    let s = begin(start())
    s = step(draw, s, 1, { type: 'away' }, at(T0 + 2000))
    expect(draw.active(s)).toEqual([2])
    s = step(draw, s, 2, { type: 'guess', text: s.word!.text }, at(T0 + 3000))
    expect(s.phase).toBe('reveal')
  })
})

describe('谁是卧底', () => {
  const deal = (n: number, seed = 5, options = { blank: false, seconds: 60, theme: '' }) => step(undercover, undercover.init(seats(n), seed, options, T0), 0, { type: 'words', civilian: '饺子', undercover: '包子' }, at(T0 + 500))
  const talk = (s: UndercoverState) => { while (s.phase === 'describe') s = step(undercover, s, speaker(s)!, { type: 'say', text: '好吃' }, at(T0 + 1000)); return s }
  /** 所有存活者投同一个人（被投的人改投别人） */
  const out = (s: UndercoverState, target: number) => { for (const i of undercover.active(s)) s = step(undercover, s, i, { type: 'vote', target: i === target ? s.alive.findIndex((a, k) => a && k !== target) : target }, at(T0 + 2000)); return s }
  const pass = (s: UndercoverState) => step(undercover, s, 0, { type: 'time' }, at(s.endsAt + 100))

  it('身份人数随人数变化，5 人以上可加白板', () => {
    const count = (n: number, blank: boolean) => undercover.init(seats(n), 1, { blank, seconds: 60, theme: '' }, T0).roles.filter((r) => r !== 'civilian').length
    expect([count(3, true), count(6, false), count(5, true), count(8, false), count(8, true)]).toEqual([1, 1, 2, 2, 3])
  })
  it('视角里只有自己的词，也不提示自己是不是卧底', () => {
    const s = deal(5)
    const bad = s.roles.indexOf('undercover'), good = s.roles.indexOf('civilian')
    expect(undercover.view!(s, bad).mine).toBe('包子')
    expect(JSON.stringify(undercover.view!(s, good))).not.toContain('包子')
    expect(undercover.view!(s, bad).roles.every((r) => r === null)).toBe(true)
    expect(JSON.stringify(undercover.view!(s, null))).not.toMatch(/饺子|包子/)
  })
  it('描述里不能直接说出自己的词，也不能抢话', () => {
    const s = deal(4)
    const who = speaker(s)!, word = undercover.view!(s, who).mine!
    expect(undercover.validate(s, who, { type: 'say', text: `就是${word}` }, at(T0))).toBeTruthy()
    expect(undercover.validate(s, (who + 1) % 4, { type: 'say', text: '好吃' }, at(T0))).toBeTruthy()
  })
  it('投票进行中不公开投给了谁', () => {
    let s = talk(deal(4))
    s = step(undercover, s, 0, { type: 'vote', target: 1 }, at(T0 + 2000))
    expect(undercover.view!(s, 2).votes[0]).toBe(-2)
    expect(undercover.view!(s, 0).votes[0]).toBe(1)
    expect(undercover.validate(s, 1, { type: 'vote', target: 1 }, at(T0))).toBeTruthy()
  })
  it('投出卧底，平民获胜', () => {
    let s = talk(deal(5))
    const bad = s.roles.indexOf('undercover')
    s = pass(out(s, bad))
    expect(undercover.result(s)!.winners).not.toContain(bad)
    expect(undercover.result(s)!.winners).toHaveLength(4)
  })
  it('卧底人数追平时获胜', () => {
    let s = deal(4)
    const bad = s.roles.indexOf('undercover')
    for (let i = 0; i < 2; i++) s = pass(out(talk(s), s.alive.findIndex((a, k) => a && k !== bad)))
    expect(undercover.result(s)!.winners).toEqual([bad])
  })
  it('平票加投一次，再平票则无人出局', () => {
    let s = talk(deal(4))
    const vote = () => { for (const [i, t] of [[0, 1], [1, 0], [2, 1], [3, 0]] as const) s = step(undercover, s, i, { type: 'vote', target: t }, at(T0 + 2000)) }
    vote()
    expect(s.tie).toEqual([0, 1])
    expect(undercover.validate(s, 0, { type: 'vote', target: 2 }, at(T0))).toBeTruthy()
    vote()
    expect(s.phase).toBe('reveal')
    expect(s.alive.every(Boolean)).toBe(true)
  })
  it('全员超时也不会卡住', () => {
    let s = undercover.init(seats(6), 9, { blank: true, seconds: 60, theme: '' }, T0)
    for (let i = 0; i < 40; i++) { const d = undercover.deadline!(s); if (!d) break; s = step(undercover, s, d.seat, d.action, at(d.at + 100, i * 31)) }
    expect(s.round).toBeGreaterThan(2)
  })
})

describe('海龟汤', () => {
  const puzzle = { id: 'x', title: '题', surface: '汤面', level: '简单' }
  const line = (verdict: string) => ({ question: '有人吗', guess: false, verdict, label: '是', note: '' }) as never
  it('问答同步、猜中即结束', () => {
    let s = step(soup, soup.init(seats(3), 1, {}, T0), 2, { type: 'pick', puzzle }, at(T0))
    s = step(soup, s, 1, { type: 'line', line: line('yes') }, at(T0))
    expect(soup.validate(s, 1, { type: 'line', line: line('solved') }, at(T0))).toBeTruthy()
    s = step(soup, s, 1, { type: 'line', line: line('solved'), answer: '汤底' }, at(T0))
    expect(soup.result(s)!.winners).toEqual([1])
  })
  it('过半同意才能看汤底', () => {
    let s = step(soup, soup.init(seats(4), 1, {}, T0), 0, { type: 'pick', puzzle }, at(T0))
    expect(needed(s)).toBe(3)
    for (const i of [0, 1]) s = step(soup, s, i, { type: 'giveup' }, at(T0))
    expect(soup.validate(s, 0, { type: 'reveal', answer: '汤底' }, at(T0))).toBeTruthy()
    s = step(soup, s, 2, { type: 'giveup' }, at(T0))
    s = step(soup, s, 2, { type: 'reveal', answer: '汤底' }, at(T0))
    expect(soup.result(s)!.winners).toEqual([])
  })
})

describe('聚餐转盘', () => {
  it('限额、去重、权限与抽中移除', () => {
    let s = wheel.init(seats(2), 1, { per: 2, drop: true }, T0)
    for (const [seat, text] of [[0, '火锅'], [0, '烧烤'], [1, '日料'], [1, '披萨']] as const) s = step(wheel, s, seat, { type: 'add', text }, at(T0))
    expect(wheel.validate(s, 0, { type: 'add', text: '湘菜' }, at(T0))).toBeTruthy()
    expect(wheel.validate(s, 1, { type: 'remove', id: s.items[0]!.id }, at(T0))).toBeTruthy()
    s = step(wheel, s, 1, { type: 'spin' }, at(T0, 123))
    const first = s.spin!.id
    expect(s.items.some((i) => i.id === first)).toBe(true)
    s = step(wheel, s, 0, { type: 'spin' }, at(T0, 456))
    expect(s.items.some((i) => i.id === first)).toBe(false)
  })
  it('落点均匀', () => {
    let s = wheel.init(seats(1), 1, { per: 2, drop: false }, T0)
    for (const text of ['甲', '乙', '丙', '丁']) s = step(wheel, s, 0, { type: 'add', text }, at(T0))
    const hits = new Map<number, number>()
    let x = 1
    for (let i = 0; i < 4000; i++) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; const id = wheel.reduce(s, 0, { type: 'spin' }, at(T0, (x ^ (x >>> 15)) >>> 0)).state.spin!.id; hits.set(id, (hits.get(id) ?? 0) + 1) }
    for (const n of hits.values()) expect(Math.abs(n - 1000)).toBeLessThan(150)
  })
})

describe('打字竞速', () => {
  it('同一种子得到同一段文字，且足够长', () => {
    for (const mode of ['poem', 'code'] as const) { expect(buildText(mode, 9)).toBe(buildText(mode, 9)); expect(buildText(mode, 9)).not.toBe(buildText(mode, 10)); expect(buildText(mode, 9).length).toBeGreaterThan(mode === 'poem' ? 400 : 1200) }
  })
  it('提前交卷与超人速度会被拒绝，正确字数多的赢', () => {
    let s = typing.init(seats(2), 3, { mode: 'poem', seconds: 60 }, T0)
    const finish = (correct: number) => ({ type: 'finish' as const, correct, keys: correct + 5, wrong: 5 })
    expect(typing.validate(s, 0, finish(80), at(s.endAt - 5000))).toBeTruthy()
    expect(typing.validate(s, 0, finish(400), at(s.endAt))).toBeTruthy()
    s = step(typing, s, 0, finish(80), at(s.endAt))
    expect(typing.result(s)).toBeNull()
    s = step(typing, s, 1, finish(95), at(s.endAt + 200))
    expect(typing.result(s)!.winners).toEqual([1])
    expect(speedOf('code', 300, 60_000)).toBe(60)
  })
  it('对手掉线时到点按 0 分结算', () => {
    let s = typing.init(seats(2), 3, { mode: 'code', seconds: 30 }, T0)
    s = step(typing, s, 0, { type: 'finish', correct: 100, keys: 110, wrong: 10 }, at(s.endAt))
    const d = typing.deadline!(s)!
    s = step(typing, s, d.seat, d.action, at(d.at))
    expect(typing.result(s)!.winners).toEqual([0])
  })
})
