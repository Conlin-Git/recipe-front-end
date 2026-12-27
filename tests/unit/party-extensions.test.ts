import { describe, expect, it } from 'vitest'
import { engine as words, UNLIMITED } from '../../src/games/codenames/engine'
import { engine as avalon } from '../../src/games/avalon/engine'
import { engine as wolf, type State } from '../../src/games/werewolf/engine'
import { engine as draw } from '../../src/games/draw/engine'
import { engine as under } from '../../src/games/undercover/engine'
import { engine as wheel, fractions, nextPool } from '../../src/games/wheel/engine'
import { engine as soup, type SoupAction, type SoupVerdict } from '../../src/games/soup/engine'
import { engine as typing, blindAt } from '../../src/games/typing/engine'
import { rngFrom } from '../../src/games/core/rng'
import type { GameEngine, SeatInfo } from '../../src/games/core/types'

const players = (n: number): SeatInfo[] => Array.from({ length: n }, (_, seat) => ({ seat, kind: 'human', name: '玩家' + seat }))
const ext = { extVersion: 1 }
const ctx = { rand: 17, now: 0 }
function step<S,A,O extends object>(game: GameEngine<S,A,O>, s: S, seat: number, action: A, now = 0): S {
  expect(game.validate(s, seat, action, { ...ctx, now })).toBeNull()
  return game.reduce(s, seat, action, { ...ctx, now }).state
}
describe('聚会桌扩展', () => {
  it('接力格不改变身份与座位，有限线索主动收手才留下 1 次', () => {
    const o = { ...words.defaultOptions, ...ext, xCarryGuess: true, xRelayCells: 2 }
    let s = words.init(players(4), 23, o, 0)
    const team = s.turn, agent = team + 2
    expect(s.key).toEqual(words.init(players(4), 23, words.defaultOptions, 0).key)
    expect(s.relay).toHaveLength(2)
    const at = s.key.indexOf(team)
    s = step(words, s, team, { type: 'clue', word: 'foobar', count: 1 })
    s = step(words, { ...s, left: 1, relay: [at] }, agent, { type: 'flip', at })
    expect(s.left).toBe(1)
    s = step(words, s, agent, { type: 'stop' })
    expect(s.carry![team]).toBe(1)
    const later = { ...s, turn: team }
    for (const count of [0, UNLIMITED]) expect(step(words, later, team, { type: 'clue', word: 'foobar', count }).carry![team]).toBe(1)
    expect(step(words, later, team, { type: 'clue', word: 'foobar', count: 1 })).toMatchObject({ left: 3, carry: [0, 0] })
  })

  it('组队、AI、超时均筛选老带新和否决换人', () => {
    const state = avalon.init(players(5), 11, { ...avalon.defaultOptions, ...ext, seconds: 90, xMixedTeam: true, xReviseTeam: true }, 0)
    const s = { ...state, round: 1, rejects: 1, log: [
      { round: 0, nth: 0, leader: 0, team: [0, 1], votes: [], passed: true, fails: 0 },
      { round: 1, nth: 0, leader: 1, team: [0, 2, 3], votes: [], passed: false, fails: null },
    ] }
    const check = (seats: number[]) => avalon.validate(s, s.leader, { type: 'team', seats }, ctx)
    expect(check([0,1,4])).toBeNull()
    expect(check([3,0,2])).toContain('否决')
    expect(check([2,3,4])).toContain('保留')
    expect(check(step(avalon,s,s.leader,{ type:'time' },s.endsAt).team)).toBeNull()
    for (const level of ['easy','normal','hard'] as const) {
      const a = avalon.ai(avalon.view!(s, s.leader), s.leader, level, rngFrom(10))
      expect(avalon.validate(s,s.leader,a,ctx)).toBeNull()
    }
  })

  it('轮换首谈绕回原位后停止，唯一最高可自辩，托管跳过，平票无自辩', () => {
    const raw = wolf.init(players(6), 2, { ...ext, xFirstSpeaker: true, xDefense: 2 }, 0)
    const day: State = { ...raw, phase: 'talk', turn: 4, first: 4 }
    const talk = (votes: number[]) => votes.reduce((s, at) => step(wolf, s, s.turn, { type: 'talk', at }), day)
    const s = talk([0,0,2,0,-2,-2])
    expect(s).toMatchObject({ defending: true, turn: 0 })
    const a = wolf.ai(wolf.view!(s,0),0,'hard',rngFrom(17))
    expect(a.at).toBe(-2)
    expect(step(wolf,s,0,a)).toMatchObject({ defending:false, phase:'vote', suspicion:s.suspicion })
    expect(talk([0,0,2,2,-2,-2]).phase).toBe('vote')
    expect(wolf.view!(s,null).seen.every(x=>!x.length)).toBe(true)
  })

  it('提前求援仅一次，首猜冲刺沿原时长计分，截止先于第二提示', () => {
    const base = draw.init(players(3), 4, { ...draw.defaultOptions, ...ext, xEarlyHint:true, xSprintSec:10 }, 0)
    let s = step(draw,base,0,{type:'choose',index:0})
    s = step(draw,s,0,{type:'assist'},1000)
    expect(draw.view!(s,null).word).toBeNull()
    expect(draw.view!(s,null).category).toEqual(s.word!.hint)
    expect(draw.validate(s,0,{type:'assist'},ctx)).toBeTruthy()
    s = step(draw,s,1,{type:'guess',text:s.word!.text},40000)
    expect(s.gained[1]).toBe(9)
    expect(draw.deadline!(s)!.at).toBe(50000)
    expect(step(draw,s,0,{type:'time'},50000).gained[0]).toBe(2)
  })

  it('短句按码点计算，描述仅本人可见，最后一人超时一起公开', () => {
    let s = under.init(players(4), 7, { ...under.defaultOptions,...ext,xSayLimit:8,xRevealTogether:true },0)
    s = step(under,s,0,{type:'words',civilian:'饺子',undercover:'包子'})
    const seat = s.order[0]!, text = '🌻'.repeat(8)
    expect(under.validate(s,seat,{ type:'say', text:text+'a' },ctx)).toBeTruthy()
    s = step(under,s,seat,{type:'say',text})
    expect(under.view!(s,seat).says[0]!.text).toBe(text)
    for (const other of [null, s.order[1]!]) expect(JSON.stringify(under.view!(s,other))).not.toContain(text)
    while(s.phase === 'describe') s = step(under,s,0,{type:'time'},s.endsAt)
    expect(under.view!(s,null).says[0]!.text).toBe(text)
    expect(s.phase).toBe('vote')
  })

  it('问签仅返两次，不返重复或无效问题，最终推理只可交一次', () => {
    const base = soup.init(players(3),1,{ ...ext,xQuestions:12,xRefund:true },0)
    let s = step(soup,base,0,{type:'pick',puzzle:{id:'test',title:'谜题',surface:'题面',level:'简单'}})
    const line = (question:string, verdict:SoupVerdict='irrelevant', guess=false):SoupAction => ({type:'line',line:{question,guess,verdict,label:'答',note:''}})
    s = step(soup,s,0,line('有猫吗'))
    s = step(soup,s,0,line(' 有猫吗 '))
    expect(s.budget!.left).toBe(11)
    s = step(soup,s,0,line('无效问题','invalid'))
    expect(s.budget!.left).toBe(11)
    s = step(soup,{...s,budget:{ ...s.budget!,left:1 }},1,line('有狗吗'))
    expect(s.budget!.left).toBe(1)
    s = step(soup,s,2,line('有牛吗'))
    expect(soup.validate(s,1,line('有鱼吗'),ctx)).toBeTruthy()
    const final = line('这是猜测','close',true)
    s=step(soup,s,1,final)
    expect(soup.validate(s,2,final,ctx)).toBeTruthy()
    expect(soup.validate(s,2,{type:'giveup'},ctx)).toBeNull()
  })

  it('先歇一轮再按提交者分权，仅剩一个候选时轮换仍然可用', () => {
    let s=wheel.init(players(2),7,{...wheel.defaultOptions,...ext,xEqualSeats:true,xSkipLast:true},0)
    for (const text of ['A','B','C']) s=step(wheel,s,text==='C'?1:0,{type:'add',text})
    expect(fractions(s.items,true)).toEqual([.25,.25,.5])
    s=step(wheel,s,0,{type:'spin'})
    expect(nextPool(s).some(i=>i.id===s.spin!.id)).toBe(false)
    const old=s.spin!.id
    s=step(wheel,s,0,{type:'remove',id:nextPool(s)[0]!.id})
    s=step(wheel,s,0,{type:'spin'})
    expect(s.spin!.id).not.toBe(old)
    expect(nextPool(s)[0]!.id).toBe(old)
  })

  it('盲冲只透露交卷状态，交齐才可见净分，完全相同则并列', () => {
    let s=typing.init(players(2),1,{ ...typing.defaultOptions,...ext,xMistakeCost:2,xBlindSec:5 },0)
    expect(blindAt(s,s.endAt-5001)).toBe(false)
    expect(blindAt(s,s.endAt-5000)).toBe(true)
    s=step(typing,s,0,{type:'finish',correct:40,wrong:3,keys:43},s.endAt)
    for(const seat of [1,null]) expect(typing.view!(s,seat)).toMatchObject({done:[null,null],received:[true,false]})
    s=step(typing,s,1,{type:'finish',correct:34,wrong:0,keys:34},s.endAt)
    expect(typing.result(typing.view!(s,null))).toMatchObject({winners:[0,1],scores:[34,34]})
  })
})
