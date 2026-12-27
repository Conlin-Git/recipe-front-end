import { expect, it, vi } from 'vitest'
import { seats, start } from './helpers'
import { engine as cities } from '../../src/games/lostcities/engine'
import { colorOf, type LostAction } from '../../src/games/lostcities/rules'
import { engine as castle } from '../../src/games/carcassonne/engine'
import { claimable, claimProblem, boardOf } from '../../src/games/carcassonne/rules'
import { engine as rail } from '../../src/games/ticket/engine'
import { engine as flip } from '../../src/games/tidebag/engine'
import { engine as relay, pair } from '../../src/games/relay/engine'
import { engine as gd, options } from '../../src/games/guandan/engine'
import { engine as tin } from '../../src/games/tinfort/engine'
import { previewOrder } from '../../src/games/tinfort/preview'
import { engine as valley, total } from '../../src/games/valley/engine'
import { engine as draw } from '../../src/games/draw/engine'
import { engine as under, type UndercoverAction } from '../../src/games/undercover/engine'
import { WatchSync } from '../../src/games/watch/sync'
import { engine as typing } from '../../src/games/typing/engine'

const ctx = { rand: 100, now: 0 }
it('R28 进线捡牌清零，随后第12次纯弃取可捡，第13次必须摸牌堆', () => {
  let { state: s } = start(cities, 2)
  const go = (a: LostAction) => {
    expect(cities.validate(s, s.turn, a, ctx)).toBeNull()
    s = cities.reduce(s, s.turn, a, ctx).state
  }
  const toss = (other: number) => go({ type: 'play', card: s.hands[s.turn]!.find(c => colorOf(c) !== other)!, to: 'pile' })
  const card = s.hands[s.turn]![0]!
  toss(-1); go({ type: 'draw', from: 'deck' }); toss(colorOf(card)); go({ type: 'draw', from: 'deck' })
  go({ type: 'play', card: s.hands[s.turn]![0]!, to: 'line' }); go({ type: 'draw', from: colorOf(card) })
  expect(s.stall).toBe(0)
  for (let i = 0; i < 12; i++) {
    const from = s.piles.findIndex(v => v.length)
    toss(from); go({ type: 'draw', from })
    expect(s.stall).toBe(i + 1)
  }
  const from = s.piles.findIndex(v => v.length); toss(from)
  expect(cities.validate(s, s.turn, { type: 'draw', from }, ctx)).toBeTruthy()
  go({ type: 'draw', from: 'deck' }); expect(s.stall).toBe(0)
})
it('R31 同一片多个地物只查图一次，派遣集合不变', () => {
  const s = start(castle, 2).state
  const reference = boardOf(s.tiles)
  const all = reference.of[0]!.map((_,i) => i).filter(i => !claimProblem(s,0,i))
  expect(all.length).toBeGreaterThan(1)
  const lookups = vi.spyOn(WeakMap.prototype, 'get')
  const list = claimable(s,0)
  const count = lookups.mock.calls.filter(([key]) => key === s.tiles).length
  lookups.mockRestore()
  expect(count).toBe(1); expect(list).toEqual(all); expect(boardOf(s.tiles)).toBe(reference)
})
it('R32 重翻上限有解保底且按颜色守恒，无解不循环', () => {
  let { state: s } = start(rail,2)
  for (const i of [0,1]) s = rail.reduce(s,i,{ type: 'keep', tickets: s.players[i]!.offer!.slice(0,2) },ctx).state
  for (const ordinary of [true,false]) {
    s.market = [0,1,2,5,5]
    s.deck = [...(ordinary ? [3] : []), ...Array(12).fill(5)]
    s.deckLeft = s.deck.length; s.discard = Array(6).fill(0)
    s.players[0]!.hand = [10,10,10,10,10,0]; s.players[1]!.hand = [9,9,9,ordinary ? 9 : 10,10,0]
    for (const p of s.players) p.cards = p.hand!.reduce((a,b) => a+b)
    const { state: z, events } = rail.reduce(s,s.turn,{ type:'take',slot:0 },ctx)
    expect(events.filter(e => e.type === 'flush').length).toBe(ordinary ? 13 : 0)
    expect(z.market.filter(c => c === 5).length).toBe(ordinary ? 2 : 3)
    for(let c=0;c<6;c++) expect([...z.market,...z.deck].filter(x=>x===c).length + z.discard[c]! +
      z.players.reduce((a,p)=>a+p.hand![c]!,0)).toBe(c===5 ? 14 : 20)
  }
})
it('R35 达标并列后全体加赛，原来第三席可以逆转', () => {
  const s = { ...start(flip,3).state, rows:[[5],[6],[10]], status:['停牌','停牌',''], turn:2, dealing:0, scores:[196,195,190], effects:[] }
  const a = {type:'stay',at:0}
  const t = flip.reduce(s,2,a,ctx).state
  expect(t.end).toBeNull(); expect(t.scores).toEqual([201,201,200]); expect(t.lap).toBe(s.lap+1)
  const z = flip.reduce({...t,rows:[[0],[0],[8]], status:s.status,turn:2,dealing:0,effects:[]},2,a,ctx).state
  expect(z.end?.winners).toEqual([2])
})
it('R36 双命中、单命中、未命中、红线保护均须私下回应，旁观席不可区分', () => {
  const s = start(relay,4,{mission:2}).state
  const probe = (x:number,y:number) => {
    const wires = [30,x,y,120].map((value,i)=>({value,owner:+(i>0),rack:+(i>0),known:false,cut:false}))
    const state = {...s,wires,marking:false}
    expect(relay.validate(state,0,pair(0,1,2),ctx)).toBeNull()
    return relay.reduce(state,0,pair(0,1,2),ctx).state
  }
  const both = probe(30,30), one = probe(10,30), miss=probe(15,20)
  for (const p of [0,2,null]) {
    expect(relay.view!(one,p)).toEqual(relay.view!(both,p))
    expect(relay.view!(miss,p)).toEqual(relay.view!(both,p))
  }
  expect(one.reply?.options).toEqual([2]); expect(both.reply?.options).toEqual([1,2])
  expect(relay.validate(miss,1,{type:'answer',at:1},ctx)).toBeTruthy()
  expect(relay.reduce(miss,1,{type:'answer',at:2},ctx).state.lives).toBe(s.lives-1)
  expect(relay.reduce(probe(15,25),1,{type:'answer',at:1},ctx).state.lives).toBe(0)
})
it('R39 整手不能让先，剩牌可让先', () => {
  const s = { ...start(gd,4,{extVersion:1,xRelayLead:true}).state,turn:0,hands:[[1],[2],[3],[4]] }
  const a = {type:'play',at:1,cards:[1]}
  expect(gd.validate(s,0,a,ctx)).toBeTruthy(); expect(options(s,0).some(x=>x.at===1)).toBe(false)
  s.hands[0]!.push(6)
  expect(gd.validate(s,0,a,ctx)).toBeNull(); expect(options(s,0).some(x=>x.at===1)).toBe(true)
})
it('R41 起始总分与普通格进驻增量一致', () => {
  const s=start(tin,2).state
  expect(s.scores).toEqual([1,1]); expect(previewOrder(s,0,{type:'march',at:1}).text).toContain('+1 分')
  expect(tin.reduce(s,0,{type:'reinforce',at:0},ctx).state.scores).toEqual([1,1])
})
it('R42 岛屿初盘和首手分数与明细一致', () => {
  for(const islands of [true,false]){
    const s=start(valley,2,{islands}).state
    expect(s.scores).toEqual(islands?[5,5]:[0,0])
    const z=valley.reduce(s,0,valley.ai(s,0,'easy',()=>0),ctx).state
    expect(z.scores).toEqual([total(z,0),total(z,1)])
  }
})
it('R45 三种时长与主动求援均遵循35%与70%提示', () => {
  for (const seconds of [60,80,120]) {
    const s=start(draw,2,{seconds,extVersion:1,xEarlyHint:true}).state
    const z=draw.reduce(s,0,{type:'choose',index:0},ctx).state
    expect(draw.deadline!(z)?.at).toBe(seconds*350)
    for (const a of [{type:'time' as const},{type:'assist' as const}]) {
      const t=draw.reduce(z,0,a,{...ctx,now:a.type==='time'?seconds*350:10}).state
      expect(t.category).toBeTruthy(); expect(draw.deadline!(t)?.at).toBe(seconds*700)
    }
  }
})
it('R46 100轮托管弃票后记录有上限，过半同意可以和局', () => {
  let s=under.init(seats(5),1,under.defaultOptions,0)
  const act=(a:UndercoverAction,seat=under.active(s)[0]??0)=>{
    const time={rand:3,now:s.endsAt}
    expect(under.validate(s,seat,a,time)).toBeNull()
    s=under.reduce(s,seat,a,time).state
  }
  act({type:'deal'})
  for(let round=0;round<100;round++){
    while(s.phase==='describe'||s.phase==='vote'){
      const p=under.active(s)[0]!
      act(under.ai(under.view!(s,p),p,'easy',()=>0))
    }
    act({type:'time'})
  }
  expect(s.idleRounds).toBe(100); expect(s.says).toHaveLength(80); expect(s.droppedSays).toBe(420)
  for(let p=0;p<5;p++) act({type:'say',text:'有点常见'})
  for(let p=0;p<5;p++) act({type:'vote',target:p<3?-3:0})
  expect(under.result(s)?.winners).toEqual([])
})
it('R48 三端同版本并发拖动、乱序回执和房主移交均收敛', () => {
  let host='a'
  const queue: Array<()=>void> = []
  const peers=['a','b','c'].map(id=>({id, receive: (_:unknown,_from:string)=>{}, move:()=>{}}))
  const clients=peers.map(peer=>new WatchSync({
    room:{info:{get host(){return host}},you:peer.id},get isHost(){return host===peer.id},now:()=>500,
    onRelay(_c:string,fn:typeof peer.receive){peer.receive=fn;return ()=>{}},
    on(k:string,fn:typeof peer.move){if(k==='room')peer.move=fn;return ()=>{}},
    relay(_c:string,data:unknown,to?:string){for(const p of peers)if(p!==peer&&(!to||p.id===to))queue.push(()=>p.receive(data,peer.id))}
  } as never))
  const flush=()=>{while(queue.length)queue.pop()!()}
  flush(); clients[0]!.update({position:1}); flush()
  clients[1]!.update({position:10}); clients[2]!.update({position:40}); flush()
  expect(clients.map(c=>[c.state.rev,c.state.position])).toEqual([[2,40],[2,40],[2,40]])
  host='b'; peers.forEach(p=>p.move()); flush()
  clients[0]!.update({position:77});flush()
  expect(clients.map(c=>c.state.position)).toEqual([77,77,77])
  clients.forEach(c=>c.dispose())
})
it('R50 相同正确数并列，结算说明保留原始数字', () => {
  const s=start(typing,2,{mode:'code',seconds:60}).state
  const r=typing.result({...s,done:[0,1].map(()=>({correct:100,keys:100,wrong:0,speed:20}))})
  expect(r?.winners).toEqual([0,1]); expect(r?.reason).toContain('正确 100 字')
})
