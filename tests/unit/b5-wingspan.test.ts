import { describe, expect, it } from 'vitest'
import { engine } from '../../src/games/wingspan/engine'
import { BIRDS } from '../../src/games/wingspan/data'
import { cheapest, type WingAction } from '../../src/games/wingspan/rules'
import { playToEnd, start } from './helpers'

const options = { extVersion: 1, xFlockSupply: true, xReverseFlight: 1 }
const ctx = { rand: 11, now: 1000 }
const table = () => {
  const { state } = start(engine,2,options,30)
  state.turn = 0
  state.phase = 'play'
  return state
}
const forest = BIRDS.filter(b => b.homes.includes(0) && b.tint === 'brown')
describe('迁徙补给与逆风起飞', () => {
  it('先付清食物才可储粮，打出后本轮全桌撤标，放弃也撤标', () => {
    const s = table(), me = s.sides[0]!, bird = forest[0]!
    me.hand = [bird.id]
    const food = cheapest(bird.cost,[5,5,5,5,5])!
    me.food = food.slice()
    const a = { type:'play' as const, row:0, card:bird.id, food, eggs:[] }
    expect(engine.validate(s,0,{ ...a,supply:0 },ctx)).toContain('付费后')
    expect(engine.reduce(s,0,a,ctx).state.supplyRow).toBe(-1)
    me.food[0]!++
    const supply = { ...a,supply:0 }
    expect(engine.validate(s,0,supply,ctx)).toBeNull()
    const next = engine.reduce(s,0,supply,ctx).state
    expect(next.supplyRow).toBe(-1)
    expect(next.sides[0]!.food).toEqual([0,0,0,0,0])
    expect(next.sides[0]!.rows[0]![0]!.stored).toBe(1)
  })
  it('只能弃本排已有蛋，保留跳过，付蛋后从左到右且不影响原状态', () => {
    const s=table(), side=s.sides[0]!
    side.rows[0] = forest.slice(0,3).map((b,i)=>({card:b.id,eggs:i===0?1:0,stored:0,tucked:0,used:false}))
    const a:WingAction = {type:'act',row:0,skip:[1],reverseEgg:0}
    expect(engine.validate(s,0,{...a,reverseEgg:1},ctx)).toContain('本排')
    expect(engine.validate(s,0,{...a,row:1,skip:[]},ctx)).toContain('本排')
    expect(engine.validate(s,0,a,ctx)).toBeNull()
    const next = engine.reduce(s,0,a,ctx).state
    expect(next.sides[0]!.flights).toBe(0)
    expect(side.flights).toBe(1)
    expect(next.sides[0]!.rows[0]![0]!.eggs).toBe(0)
    expect(next.tasks).toEqual([{t:'bird',row:0,col:0},{t:'bird',row:0,col:2},{t:'end'}])
  })
  it('经典局拒绝扩展动作，三档 AI 均可走完扩展局', () => {
    const classic = start(engine,2,{xReverseFlight:2,xFlockSupply:true}).state
    expect(classic.supplyRow).toBeUndefined()
    expect(classic.sides[0]!.flights).toBeUndefined()
    classic.phase='play'
    expect(engine.validate(classic,classic.turn,{type:'act',row:0,skip:[],reverseEgg:0},ctx)).toContain('逆风')
    for (const difficulty of ['easy','normal','hard'] as const) playToEnd(engine,2,{seeds:1,options,difficulty})
  })
})
