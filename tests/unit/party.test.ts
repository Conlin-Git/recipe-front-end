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
    expect(draw.active(s)).toEqual([0, 2])
    s = step(draw, s, 2, { type: 'guess', text: s.word!.text }, at(T0 + 3000))
    expect(s.phase).toBe('reveal')
  })
  it('画手被托管：自动跳过这一幅，不让大家对着白纸等满整轮；猜题的人还是原来那样', () => {
    const s = begin(start())
    expect(draw.active(s)).toEqual([0, 1, 2])
    const quit = draw.ai(draw.view!(s, 0), 0, 'normal', Math.random)
    expect(quit).toEqual({ type: 'giveup' })
    expect(step(draw, s, 0, quit, at(T0 + 3000)).phase).toBe('reveal')
    for (const seat of [1, 2]) expect(draw.ai(draw.view!(s, seat), seat, 'normal', Math.random)).toEqual({ type: 'away' })
    expect(draw.ai(draw.view!(start(), 0), 0, 'normal', Math.random)).toEqual({ type: 'choose', index: 0 })
    // 猜中的、公布答案时都不用再动
    expect(draw.active(step(draw, s, 1, { type: 'guess', text: s.word!.text }, at(T0 + 2000)))).toEqual([0, 2])
    expect(draw.active(step(draw, s, 0, { type: 'giveup' }, at(T0 + 2000)))).toEqual([])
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
  it('走了的人不用等、也不替他点头：还在桌上的过半才揭晓', () => {
    const ask = (n: number, gone: number[], yes: number[]) => {
      let s = step(soup, soup.init(seats(n), 1, {}, T0), 0, { type: 'pick', puzzle }, at(T0))
      for (const seat of yes) s = step(soup, s, seat, { type: 'giveup' }, at(T0))
      return step(soup, s, yes[0]!, { type: 'gone', seats: gone }, at(T0))
    }
    const open = (s: ReturnType<typeof ask>) => soup.validate(s, 0, { type: 'reveal', answer: '汤底' }, at(T0)) === null
    // 两人走一个：剩下的自己说了算。三人走一个、四人走两个：剩下两个人都要点头，一个人点一下不能揭晓
    expect([open(ask(2, [1], [0])), open(ask(3, [2], [0])), open(ask(3, [2], [0, 1])), open(ask(4, [2, 3], [0])), open(ask(4, [2, 3], [0, 1]))]).toEqual([true, false, true, false, true])
    // 离席的同意票作废，回桌后要重新投。
    expect([needed(ask(5, [4], [0])), needed(ask(5, [4], [0, 4])), needed(ask(5, [], [0]))]).toEqual([3, 3, 3])
    expect(open(ask(5, [], [0, 1]))).toBe(false)
    const before = ask(5, [4], [0, 1, 4])
    expect(before.giveup).toEqual([0, 1])
    expect(open(before)).toBe(false)
    expect(open({ ...before, giveup: [0, 1, 4] })).toBe(false) // 旧版局面仍留着离席者的票
    const back = step(soup, before, 0, { type: 'gone', seats: [] }, at(T0))
    expect(open(back)).toBe(false)
    expect(open(step(soup, back, 4, { type: 'giveup' }, at(T0)))).toBe(true)
    const rejoined = step(soup, before, 4, { type: 'giveup' }, at(T0))
    expect(rejoined.gone).toEqual([])
    expect(open(rejoined)).toBe(true)
    expect(open(ask(4, [3], [0, 1, 3]))).toBe(true)
    // 谁都不会因此被说成「轮到你」，也不会有人替他点头
    expect(soup.active(ask(3, [2], [0]))).toEqual([])
    expect(ask(3, [2], [0]).giveup).toEqual([0])
  })
  it('多轮问答只保留最近 200 条，玩家计数和结算仍统计整局', () => {
    let s = step(soup, soup.init(seats(3), 1, {}, T0), 0, { type: 'pick', puzzle }, at(T0))
    for (let i = 0; i < 402; i++) {
      if (i === 200) expect(s.dropped).toBeUndefined()
      s = soup.reduce(s, i % 3, { type: 'line', line: line('yes') }, at(T0)).state
    }
    expect(s.lines).toHaveLength(200)
    expect([0, 1, 2].map((i) => soup.score!(s, i))).toEqual([134, 134, 134])
    s = step(soup, s, 1, { type: 'line', line: line('solved'), answer: '汤底' }, at(T0))
    expect(soup.score!(s, 1)).toBe(135)
    expect(soup.result(s)).toMatchObject({ winners: [1], reason: '问了 403 次，猜中了真相' })
  })
  it('没点过「看汤底」的人不能报谁走了；乱报的挡住；旧房间没有这一项照样能玩', () => {
    let s = step(soup, soup.init(seats(4), 1, {}, T0), 0, { type: 'pick', puzzle }, at(T0))
    expect(soup.validate(s, 0, { type: 'gone', seats: [1] }, at(T0))).toMatch(/[一-龥]/)
    s = step(soup, s, 0, { type: 'giveup' }, at(T0))
    for (const list of [null, 'x', { length: 1 }, [4], [-1], [0.5], ['1'], [null], [1, 1], Array(3000).fill(0)]) expect(soup.validate(s, 0, { type: 'gone', seats: list } as never, at(T0)), JSON.stringify(list)?.slice(0, 30)).toMatch(/[一-龥]/)
    const { gone: _gone, ...old } = s
    expect([needed(old as never), soup.active(old as never)]).toEqual([3, []])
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
  it('抽中就拿掉：每个只会抽中一次，剩一个就不再转', () => {
    for (let rand = 1; rand <= 40; rand++) {
      let s = wheel.init(seats(1), 1, { per: 2, drop: true }, T0)
      for (const text of ['甲', '乙', '丙']) s = step(wheel, s, 0, { type: 'add', text }, at(T0))
      const got: string[] = []
      for (let k = 0; k < 2; k++) { s = step(wheel, s, 0, { type: 'spin' }, at(T0, rand * 977 + k * 31)); got.push(s.items.find((i) => i.id === s.spin!.id)!.text) }
      expect(s.items).toHaveLength(2)
      s = step(wheel, s, 0, { type: 'spin' }, at(T0, rand))
      expect([s.items.length, s.spin]).toEqual([1, null])
      expect(new Set([...got, s.items[0]!.text]).size).toBe(3)
      expect(s.history).toEqual([...got, s.items[0]!.text])
      expect(wheel.validate(s, 0, { type: 'spin' }, at(T0))).toContain(`只剩「${s.items[0]!.text}」了`)
      // 再加一个就又能转
      s = step(wheel, s, 0, { type: 'add', text: '丁' }, at(T0))
      expect(step(wheel, s, 0, { type: 'spin' }, at(T0, rand)).items).toHaveLength(2)
    }
    // 没开这条房规：两个选项可以一直转
    let s = wheel.init(seats(1), 1, { per: 2, drop: false }, T0)
    for (const text of ['甲', '乙']) s = step(wheel, s, 0, { type: 'add', text }, at(T0))
    for (let k = 0; k < 5; k++) s = step(wheel, s, 0, { type: 'spin' }, at(T0, k * 7919))
    expect(s.items).toHaveLength(2)
  })
  it('能拿掉别人选项的是房主坐的那个座位，不是一号座', () => {
    const open = (hostSeat?: unknown) => { let s = wheel.init(seats(3), 1, { per: 2, drop: false, hostSeat } as never, T0); s = step(wheel, s, 1, { type: 'add', text: '火锅' }, at(T0)); return (seat: number) => wheel.validate(s, seat, { type: 'remove', id: 1 }, at(T0)) }
    expect([0, 1, 2].map((seat) => open(2)(seat) === null)).toEqual([false, true, true])
    for (const odd of [undefined, null, -1, 3, 1.5, '2', NaN, {}]) expect([0, 1, 2].map((seat) => open(odd)(seat) === null), String(odd)).toEqual([true, true, false])
    // 开着的旧房间没记房主
    const { host: _host, ...old } = step(wheel, wheel.init(seats(2), 1, { per: 2, drop: false }, T0), 1, { type: 'add', text: '火锅' }, at(T0))
    expect([wheel.validate(old as never, 0, { type: 'remove', id: 1 }, at(T0))]).toEqual([null])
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

it('打字未输入不能交正分，双方超时保持全员平局协议', () => {
  let s = typing.init(seats(2), 4, { mode: 'poem', seconds: 30 }, T0)
  expect(typing.validate(s, 0, { type: 'finish', correct: 1, keys: 0, wrong: 0 }, at(s.endAt))).toBeTruthy()
  for (let i = 0; i < 2; i++) {
    const due = typing.deadline!(s)!
    s = step(typing, s, due.seat, due.action, at(due.at))
  }
  expect(typing.result(s)).toMatchObject({ winners: [0, 1], scores: [0, 0] })
})
