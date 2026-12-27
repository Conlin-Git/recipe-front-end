import { expect, it } from 'vitest'
import { playToEnd, start } from './helpers'
import { engine as cc } from '../../src/games/carcassonne/engine'
import { typeIndex, STEP } from '../../src/games/carcassonne/data'
import { recallable, totalOf } from '../../src/games/carcassonne/rules'
import { engine as rail } from '../../src/games/ticket/engine'
import { POINTS, TRACKS, TOUCH, otherEnd } from '../../src/games/ticket/data'
import { hubBonus, hubCount } from '../../src/games/ticket/rules'

const c = {extVersion:1,xInfill:2,xRecall:2,quick:true}
const t = {extVersion:1,xHubBonus:3,xInterline:2,trains:20}
const ctx = {now:0,rand:9}
it('四边补缺只得一次，派遣不补发', () => {
  const s = start(cc,2,c).state
  const i = s.turn
  const village = {x:0,y:0,t:typeIndex('B'),r:0,seat:i}
  s.tiles = [...STEP.map(([x,y])=>({...village,x,y})),village]
  s.stage='man'
  s.hand=null
  const skipped = cc.reduce(s,i,{type:'skip'},ctx).state
  expect(totalOf(skipped.points[i]!)).toBe(2)
  const claimed = cc.reduce(s,i,{type:'claim', feat:0},ctx).state
  expect(claimed.points[i]!.fill).toBeUndefined()
})
it('落地后闭合的城不能召回，尚未闭合的道路可召回，次数仅扣本人', () => {
  const s = start(cc,2,c).state, i=s.turn
  s.men=[{seat:i,tile:0,feat:0},{seat:i,tile:0,feat:1}]
  s.hand=typeIndex('E')
  const n = cc.reduce(s,i,{type:'place',x:0,y:-1,r:2},ctx).state
  expect(recallable(n,i)).toEqual([{seat:i,tile:0,feat:1}])
  expect(cc.validate(n,i,{type:'recall',tile:0,feat:0},ctx)).toBeTruthy()
  const next=cc.reduce(n,i,{type:'recall',tile:0,feat:1},ctx).state
  expect(next.recalls![i]).toBe(1)
  expect(next.recalls![1-i]).toBe(2)
  expect(next.men).toEqual([])
  expect(next.points[i]!.city).toBe(4)
})
it('灰色三节二红二蓝，不可混机车，扣三节并触发最后一轮', () => {
  const s = start(rail,2,t).state, seat=s.turn, p=s.players[seat]!
  const id = TRACKS.find(track => track.color===null && track.len===3)!.id
  s.phase='turn'
  p.trains=5
  p.hand=[2,2,0,0,0,1]
  const a = {type:'claim' as const,track:id,color:0 as const,pair:1 as const,locos:0}
  expect(rail.validate(s,seat,a,ctx)).toBeNull()
  expect(rail.validate(s,seat,{...a,locos:1},ctx)).toBeTruthy()
  expect(rail.validate(s,seat,{...a,pair:0},ctx)).toBeTruthy()
  const next=rail.reduce(s,seat,a,ctx).state
  expect(next.players[seat]).toMatchObject({trains:2,interline:1,hand:[0,0,0,0,0,1]})
  expect(next.lastTurns).toBe(2)
})
it('枢纽独立种子保留发牌顺序，首位连两城加分，公告无车票信息', () => {
  const s=start(rail,3,t).state, seat=s.turn, city=s.hub!.city
  expect(s.deck).toEqual(start(rail,3).state.deck)
  const ids=TOUCH[city]!
  expect(new Set(ids.map(x=>otherEnd(TRACKS[x]!,city))).size).toBeGreaterThanOrEqual(3)
  const first = TRACKS[ids[0]!]!
  const next = TRACKS[ids.find(id => otherEnd(first,city)!==otherEnd(TRACKS[id]!,city))!]!
  s.phase='turn'
  s.owner[first.id]=seat
  expect(hubCount(s,seat)).toBe(1)
  s.players[seat]!.hand=[6,6,6,6,6,0]
  const n = rail.reduce(s,seat,{type:'claim',track:next.id,color:next.color??0,locos:0},ctx)
  expect(n.state.hub!.winner).toBe(seat)
  expect(n.state.players[seat]!.score).toBe(POINTS[next.len]!+3)
  expect(hubBonus(n.state,seat)).toBe(0)
  expect(rail.viewEvents!(n.events,null).some(e=>e.type==='made' || 'ticket' in e)).toBe(false)
})
it('地图双扩展可完成整局', () => {
  playToEnd(cc,3,{options:c,seeds:1})
  playToEnd(rail,3,{options:t,seeds:2})
})
