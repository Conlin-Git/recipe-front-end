import { it, expect } from 'vitest'
import { playToEnd, start } from './helpers'
import { engine as uno } from '../../src/games/uno/engine'
import { playable } from '../../src/games/uno/model'
import { engine as davinci } from '../../src/games/davinci/engine'
import { engine as love } from '../../src/games/loveletter/engine'
import { GUARD, MAID, PRIEST, KING, PRINCE } from '../../src/games/loveletter/data'
const u = {extVersion:1,xColorGate:3,xDrawChoice:2}
const d = {extVersion:1,xDecoy:2,xColorRelay:true}
const l = {extVersion:1,xScout:true,xOpenSearch:true}
const ctx = {now:0,rand:123}

it('站点改色仍可接数字，最后一张直接胜', () => {
  const s = start(uno,2,u).state
  s.phase = 'play'
  s.color = 'r'
  s.hands = [['r3a','g3a'],['b3a','g5a']]
  s.counts = [2,2]
  s.turn = 0
  const a = {type:'play' as const,card:'r3a',color:'g' as const}
  const n = uno.reduce(s,0,a,ctx).state
  expect(n.color).toBe('g')
  expect(playable(n,'b3a')).toBe(true)
  s.hands[0] = ['r3a']
  s.counts[0] = 1
  expect(uno.reduce(s,0,{type:'play',card:'r3a'},ctx).state.winner).toBe(0)
})
it('保留第二张后第一张置底，仅本人可看，罚摸禁用', () => {
  const s = start(uno,2,u).state
  s.phase = 'play'
  s.deck = ['y1a','r2a','b3a']
  s.left = 3
  s.color = 'r'
  const a = {type:'chooseDraw' as const}, i = s.turn
  expect(uno.validate({...s,pending:4},i,a,ctx)).toBeTruthy()
  expect(uno.validate({...s,left:1},i,a,ctx)).toBeTruthy()
  expect(start(uno,2,{...u,drawUntil:true}).state.choices).toBeUndefined()
  const n = uno.reduce(s,i,a,ctx).state
  expect(uno.view!(n,i).preview).toEqual(['b3a','r2a'])
  expect(uno.view!(n,1-i).preview).toEqual([])
  const end = uno.reduce(n,i,{type:'keep',index:1},ctx).state
  expect(end.deck).toEqual(['b3a','y1a'])
  expect(end.drawn).toBe('r2a')
  expect(end.choices![i]).toBe(1)
})
it('黑白接力限制第二猜，猜错可亮旧藏新', () => {
  let s = start(davinci,2,d).state
  const i = s.turn, to = 1-i
  s = davinci.reduce(s,i,{type:'draw',c:s.left[0]?0:1},ctx).state
  const tile = s.rows[to]![0]!
  s = davinci.reduce(s,i,{type:'guess',to,at:0,n:tile.n!},ctx).state
  s.rows[to]![1]!.c = tile.c
  const a = {type:'guess' as const,to,at:1,n:(s.rows[to]![1]!.n!+1)%12}
  expect(davinci.validate(s,i,a,ctx)).toContain('换色')
  s.rows[to]![1]!.c = tile.c ? 0 : 1
  const reveal = davinci.reduce(s,i,a,ctx).state
  expect(reveal.phase).toBe('reveal')
  const next = davinci.reduce(reveal,i,{type:'reveal',at:0},ctx).state
  expect(next.rows[i]!.find(t=>t.k===s.drawn!.k)?.up).toBe(false)
  expect(next.decoys![i]).toBe(1)
  expect(davinci.reduce(reveal,i,{type:'showDrawn'},ctx).state.decoys![i]).toBe(2)
})
it('公开搜查双猜命中，保护目标不能触发', () => {
  const s = start(love,3,l).state
  s.turn = 0
  s.players[0]!.hand = [GUARD,MAID]
  s.players[1]!.hand = [PRIEST]
  const a = {type:'play' as const,card:GUARD,target:1,guess:KING,second:PRIEST}
  expect(love.validate(s,0,a,ctx)).toBeNull()
  expect(love.validate(s,0,{...a,second:KING},ctx)).toBeTruthy()
  const n = love.reduce(s,0,a,ctx).state
  expect(n.search![0]).toBe(false)
  expect(n.players[1]!.out).toBe(true)
  expect(n.known[2]![0]).toBe(MAID)
  s.players[1]!.safe = s.players[2]!.safe = true
  expect(love.validate(s,0,a,ctx)).toBeTruthy()
  expect(love.reduce(s,0,{type:'play',card:GUARD},ctx).state.search![0]).toBe(true)
})
it('侍女私看仅自己事件可见，不能改看暗弃牌', () => {
  const s = start(love,2,l).state, i = s.turn
  s.players[i]!.hand=[MAID,PRINCE]
  const a = {type:'play' as const,card:MAID,scout:true}
  expect(love.validate({...s,left:0},i,a,ctx)).toBeTruthy()
  const {state,events} = love.reduce(s,i,a,ctx)
  expect(state.players[i]!.safe).toBe(false)
  expect(love.viewEvents!(events,i).find(e=>e.type==='scout')!.card).toBe(s.deck.at(-1))
  expect(love.viewEvents!(events,1-i).find(e=>e.type==='scout')!.card).toBeNull()
})
it('三款双扩展整局可结算，百搭兼容', () => {
  playToEnd(uno,4,{options:u,seeds:3})
  playToEnd(love,3,{options:l,seeds:2})
  playToEnd(davinci,3,{options:{...d,joker:true},seeds:2})
})
