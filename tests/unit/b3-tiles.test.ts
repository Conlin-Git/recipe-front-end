import { expect, it } from 'vitest'
import { playToEnd, start } from './helpers'
import { engine as kd } from '../../src/games/kingdomino/engine'
import { tally, withTile, mayPost, seatOf, gates, gridOf, at } from '../../src/games/kingdomino/rules'
import { engine as pw } from '../../src/games/patchwork/engine'
import { seam } from '../../src/games/patchwork/rules'
import { engine as lc } from '../../src/games/lostcities/engine'
import { routeScore, routeBlock, deal, campColor } from '../../src/games/lostcities/rules'
const k = { extVersion:1, xTradeGate:5, xRoyalPost:true, quests:true, grand:true }
const p = { extVersion:1, xSeamRebate:2, xQuickStitch:true }
const l = { extVersion:1, xBaseCamp:5, xSurveyPass:true, rounds:3 as const }
const ctx = {now:1,rand:1}
it('驿站限同一人一次，两格只认旧同类，商路不计城堡', () => {
  const s = start(kd, 2, k).state
  const seat = seatOf(s)!
  const next = kd.reduce(s, seat, {type:'pick',id:s.next[0]!.id,post:true}, ctx).state
  next.next = [{id:9,seat:null}]
  expect(mayPost(next,seat,9)).toBe(false)
  const empty = {tiles:[],dropped:[],post:1}
  const spot = {turn:0,row:1,col:0}
  expect(tally(withTile(empty,1,spot),s).post).toBe(0)
  expect(tally(withTile(withTile(empty,2,spot),1,{...spot,row:2}),s).post).toBe(6)
  const g = gridOf(empty,5)
  for (const [r,c,v] of [[0,1,1],[1,1,2],[0,2,3]] as const) g.kind[at(g,r,c)] = v
  expect(gates(g)).toHaveLength(0)
  g.kind[at(g,-1,1)] = 0
  expect(gates(g)).toHaveLength(1)
})
it('赶工先支付再返，接触同一布两边只算一次，少走一格绕过皮补丁', () => {
  const s = start(pw,2,p).state
  s.players[0]!.at = 24
  s.players[1]!.at = 25
  s.ring = [1]
  const first = {turn:0, flipped:false, row:0,col:0,id:0}
  s.players[0]!.sewn = [first]
  const a = { type:'buy' as const, pick:0, turn:0,flipped:false,row:1,col:0,quick:true }
  expect(seam(s,0,{...a,id:1})).toEqual({count:1,refund:0})
  s.players[0]!.sewn.push({...first,id:3,row:2})
  expect(seam(s,0,{...a,id:1})).toEqual({count:2,refund:1})
  s.players[0]!.buttons = 2
  expect(pw.validate(s,0,a,ctx)).toBeTruthy()
  s.players[0]!.buttons = 3
  const end = pw.reduce(s,0,a,ctx).state
  expect(end.players[0]).toMatchObject({at:25,buttons:1,rushed:true})
  expect(end.holding).toBeNull()
})
it('两押注后六改五得一次驿路奖，保留原牌，下一局重置', () => {
  const s = start(lc,2,l).state, i = s.turn
  s.lines[i]![0]=[0,1,4,5]
  s.hands[i]=[7]
  const a = {type:'play' as const,card:7,to:'line' as const,shift:-1}
  expect(lc.validate(s,i,a,ctx)).toBeNull()
  const next = lc.reduce(s,i,a,ctx).state
  expect(next.lines[i]![0]).toEqual([0,1,4,5,7])
  expect(routeScore(next,i,next.lines[i]![0]!)).toMatchObject({sum:12,camp:5,net:-19})
  expect(routeBlock(next,i,6)).toBeTruthy()
  expect(routeBlock(next,i,8,1)).toBeTruthy()
  deal(next,0,()=>0.5,null)
  expect(next.surveys).toEqual([null,null])
  expect(campColor(next)).toBe(1)
})
it('完整双扩展对局，兼容双人两国王、考题、大王国和三局制', () => {
  playToEnd(kd,2,{options:k,seeds:1})
  playToEnd(pw,2,{options:p,seeds:1})
  playToEnd(lc,2,{options:l,seeds:1})
})
