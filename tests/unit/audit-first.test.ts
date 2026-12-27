// @vitest-environment jsdom
import { expect, it, vi, onTestFinished } from 'vitest'
import { createApp, reactive, nextTick, type Component } from 'vue'
import { seats, start } from './helpers'
import { engine as vegas } from '../../src/games/lasvegas/engine'
import Vegas from '../../src/games/lasvegas/View.vue'
import { goalPoints } from '../../src/games/wingspan/rules'
import { engine as birds } from '../../src/games/wingspan/engine'
import { engine as catan, MAX_ROUNDS } from '../../src/games/catan/engine'
import { engine as city, MARK_VALUE, TURN_LIMIT } from '../../src/games/machikoro/engine'
import { engine as azul, ROUND_LIMIT } from '../../src/games/azul/engine'
import { CENTER } from '../../src/games/azul/rules'
import { engine as five } from '../../src/games/gomoku/engine'
import Five from '../../src/games/gomoku/View.vue'
import { checkpointDue } from '../../src/games/jump/rules'
import { engine as blocks, reportOf, survived, TIE_MS } from '../../src/games/tetris/engine'
import { DuelLog, replayDuel, consistent } from '../../src/games/tetris/duelProof'
import { Tetris } from '../../src/games/tetris/sim'
import { engine as uno, MAX_TURNS } from '../../src/games/uno/engine'
import { engine as words } from '../../src/games/codenames/engine'
import { engine as incan } from '../../src/games/incan/engine'
import { engine as love } from '../../src/games/loveletter/engine'
import { MAID, PRINCE } from '../../src/games/loveletter/data'
import { engine as cats } from '../../src/games/kittens/engine'
import { engine as rummi } from '../../src/games/rummikub/engine'
import Rummi from '../../src/games/rummikub/View.vue'
import { engine as mahjong } from '../../src/games/mahjong/engine'
import Mahjong from '../../src/games/mahjong/View.vue'

vi.hoisted(() => Object.assign(globalThis, {
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  ResizeObserver: class { observe() {} disconnect() {} unobserve() {} },
}))
vi.mock('../../src/design-system/sound', async load => ({ ...await load<object>(), play() {}, vibrate() {} }))
vi.mock('../../src/design-system/lively', async load => ({ ...await load<object>(), ambient: () => true }))
const ctx = { rand: 1234, now: 60000 }
function mount(view: Component, state: any, n: number) {
  vi.useFakeTimers()
  const root = document.body.appendChild(document.createElement('div'))
  const listeners = new Set<(...args: any[]) => void>()
  const session = reactive({ players: seats(n), mySeat: 0, mode: 'local', state, isMyTurn: true, active: [0], busy: false, result: null,
    dispatch: vi.fn(), onEvents(fn: (...args: any[]) => void) { listeners.add(fn); return () => listeners.delete(fn) } })
  const app = createApp(view, { session, conn: null })
  app.mount(root)
  let alive = true
  const unmount = () => { if (alive) app.unmount(); alive = false; root.remove() }
  onTestFinished(() => { unmount(); vi.restoreAllMocks(); vi.useRealTimers() })
  return { root, session, unmount, emit: (...args: any[]) => listeners.forEach(fn => fn(...args)) }
}

it('R01-1 抛出收益飘字后立即离桌，收回飘字和等待计时', async () => {
  const s = start(vegas, 2).state
  const { emit, unmount } = mount(Vegas, s, 2)
  emit([{ type: 'pass', seat: 0 }], s)
  expect(vi.getTimerCount()).toBeGreaterThanOrEqual(2)
  unmount()
  await vi.advanceTimersByTimeAsync(1)
  expect(vi.getTimerCount()).toBe(0)
  await vi.advanceTimersByTimeAsync(2000)
})
it('R01-2 暗置现金的本人、旁观、明分和终局视角', () => {
  const s = start(vegas, 2, {secretCash:true}).state
  s.wallets = [[9],[5,6]]; s.income = [[9,11]]
  expect(vegas.view!(s, 0).wallets).toEqual([[9],[]])
  expect(vegas.view!(s, null).income).toEqual([[0,0]])
  expect(vegas.viewEvents!([{type:'settle',income:[9,11]}], 1, s)[0]!.income).toEqual([0,11])
  expect(vegas.view!({...s,secretCash:false}, null).wallets).toEqual(s.wallets)
  expect(vegas.view!({...s,phase:'over'}, null).wallets).toEqual(s.wallets)
})
it('R03 方桌、经典均分、计数和零目标', () => {
  expect(start(birds, 2, {goals:'average'}).state.options.goals).toBe('average')
  expect(goalPoints(0,[3,3,2,0],'rank')).toEqual([4,4,1,0])
  expect(goalPoints(0,[3,3,2,0],'average')).toEqual([3,3,1,0])
  expect(goalPoints(0,[3,3,3,3],'average')).toEqual([1,1,1,1])
  expect(goalPoints(0,[6,0],'count')).toEqual([5,0])
})
it('R06 卡坦最后一轮同分和已达标的优先级', () => {
  const s = start(catan, 3).state
  Object.assign(s, { phase:'main', turn:0, first:0, rolled:true, turns:MAX_ROUNDS * 3 })
  const end = catan.reduce(s,0,{type:'end'},ctx).state
  expect(catan.result(end)!.winners).toEqual([0,1,2])
  expect(catan.result({...end, winner:1})!.winners).toEqual([1])
})
it('R07 限轮折算临界值和同值并列', () => {
  const s = start(city,2).state
  s.phase = 'over'; s.turns = TURN_LIMIT * 2
  s.towns[1]!.marks = ['airport']; s.towns[1]!.coins = 0
  for(const [d, expected] of [[-1,[1]],[0,[0,1]],[1,[0]]] as const) {
    s.towns[0]!.coins = MARK_VALUE + d
    const r = city.result(s)!
    expect(r.winners).toEqual(expected)
    expect(r.reason).toContain(String(MARK_VALUE))
  }
})
it('R08 地板扣分钳零，19、20 轮以及恰好铺满的收场原因', () => {
  const s = start(azul,2).state
  Object.assign(s,{turn:0, factories:s.factories.map(()=>[]),center:[1,1],marker:false,first:1})
  const take = {type:'take',from:CENTER,color:1,row:-1} as const
  s.round = ROUND_LIMIT - 1
  expect(azul.reduce(s,0,take,ctx).state.over).toBe(false)
  s.round++
  for (const pts of [0,1,2]) {
    s.boards[0]!.score=pts
    const r=azul.reduce(s,0,take,ctx)
    expect(r.events.find(e=>e.type==='floor')).toMatchObject({penalty:-2,delta:0-pts,score:0})
    expect(azul.result(r.state)!.reason).toContain('轮上限')
  }
  s.boards[0]!.wall.fill(1,0,5)
  expect(azul.result(azul.reduce(s,0,take,ctx).state)!.reason).not.toContain('轮上限')
})
it('R09 单机第三手等电脑，第四手再允许悔棋', async () => {
  const s=start(five,2).state
  Object.assign(s,{solo:true,undo:true,turn:1,moves:[0,1,2]})
  const {root,session} = mount(Five,s,2)
  session.isMyTurn=false
  const undo=()=>[...root.querySelectorAll('button')].find(b=>b.textContent?.includes('悔棋'))!
  await nextTick()
  expect(undo().disabled).toBe(true)
  session.state.moves.push(3);session.state.turn=0;session.isMyTurn=true
  await nextTick()
  expect(undo().disabled).toBe(false)
})
it('R10 增量轨迹按检查点保存，1000 次得分含最后刷盘复制量小于一万', () => {
  let through=0,copies=0
  for(let i=1;i<=1000;i++) if(checkpointDue(i,through)){through=i;copies+=i}
  expect(through).toBeGreaterThan(880)
  expect(copies+1000).toBeLessThan(10000)
})

function terminal(seed=7,wait=0) {
  const game=new Tetris(seed,true), log=new DuelLog(game)
  game.advance(wait)
  while(!game.dead && game.time < 10000) {
    game.input({t:game.time,key:'hard',down:true})
    game.advance(game.time+40)
  }
  expect(game.dead).toBe(true)
  return {type:'dead' as const,me:reportOf(game),foe:null,trace:log.save()}
}
it('R11 权威双人重放，两种到达顺序的同帧顶出，缺失或错误记录不计胜负', () => {
  const a=terminal()
  const s={...blocks.init(seats(2),7,{},0),verified:true}
  for(const i of [0,1]) {
    const next=blocks.reduce(s,i,a,ctx).state
    expect(next.reports[1-i]).toBeNull()
    expect(blocks.result(blocks.reduce(next,1-i,a,ctx).state)!.winners).toEqual([0,1])
  }
  for(const invalid of [{...a,trace:null},{...a,trace:'!.'},{...a,me:{...a.me,sent:a.me.sent+1}}]) {
    const r=blocks.result(blocks.reduce(s,0,invalid,ctx).state)!
    expect(r.reason).toContain('待复核')
    expect(r.unranked).toBe(true)
    expect(r.scores).toBeUndefined()
    expect(r.winners).toEqual([])
  }
  expect(blocks.validate(s,0,a,{rand:0,now:s.startAt+1})).toBeTruthy()
})
it('R11 恢复后重放与垃圾行补发、重复、缺批', () => {
  const sim=new Tetris(91,true),old=new DuelLog(sim)
  sim.input({t:33,key:'left',down:true});sim.advance(110)
  const resumed=Tetris.load(sim.save())!,log=new DuelLog(resumed,old.save())
  log.resume(old.cursor())
  resumed.input({t:250,key:'hard',down:true});resumed.advance(500)
  expect(replayDuel({seed:91},1,500,log.save())!.game.save()).toEqual(resumed.save())
  const attacker={ms:2000,out:[{t:5,lines:1},{t:20,lines:2}],received:[]}
  const packet={seq:2,t:100,lines:3,sync:true}
  expect(consistent({ms:2000,out:[],received:[packet]},attacker)).toBe(true)
  expect(consistent({ms:2000,out:[],received:[packet,packet]},attacker)).toBe(false)
  expect(consistent({ms:2000,out:[],received:[]},attacker)).toBe(false)
})
it('R11 99/100/101 毫秒保活和到期前 1 毫秒结算', () => {
  expect([99,100,101].map(d=>survived(4000+d,4000))).toEqual([false,true,true])
  const s=blocks.init(seats(2),7,{},0),a=terminal()
  const first=blocks.reduce(s,0,a,ctx).state
  const due=blocks.deadline!(first)!
  for(const d of [99,100,101]) {
    const alive={type:'alive' as const,me:{...a.me,ms:a.me.ms+d},foe:null}
    expect(!blocks.validate(first,1,alive,ctx)).toBe(d>=TIE_MS)
  }
  for(const delta of [-500,-1,0]) expect(!blocks.validate(first,1,due.action,{rand:1,now:due.at+delta})).toBe(delta===0)
})
it('R11 权威重放在 100 毫秒末步顶出时比较双方得分，末步仍活着时直接获胜', () => {
  const s={...blocks.init(seats(2),7,{},0),verified:true}
  const a=terminal(),b=terminal(7,TIE_MS)
  expect(b.me.ms-a.me.ms).toBe(TIE_MS)
  const first=blocks.reduce(s,0,a,ctx).state
  expect(blocks.result(blocks.reduce(first,1,b,ctx).state)!.winners).toEqual([0,1])
  const alive=new Tetris(7,true),log=new DuelLog(alive)
  alive.advance(b.me.ms)
  const action={type:'alive' as const,me:reportOf(alive),trace:log.save(),foe:null}
  expect(blocks.validate(first,1,action,ctx)).toBeNull()
  expect(blocks.result(blocks.reduce(first,1,action,ctx).state)!.winners).toEqual([1])
  expect(blocks.result(blocks.reduce(first,1,{...b,type:'alive'},ctx).state)!.winners).toEqual([])
})
it('R12 双空有万能牌必须出，真无牌一圈停局，限局独立原因', () => {
  const s=start(uno,2).state
  Object.assign(s,{turn:0,phase:'play',color:'r',pile:['r0a'],deck:[],left:0,pending:0,hands:[['wW0'],['b2a']]})
  const a={type:'draw' as const}
  expect(uno.validate(s,0,a,ctx)).toBeTruthy()
  s.hands[0]=['y3a']
  const next=uno.reduce(s,0,a,ctx).state
  expect(uno.reduce(next,1,a,ctx).state.haltReason).toBe('blocked')
  expect(uno.result(uno.reduce({...s,turns:MAX_TURNS-1},0,a,ctx).state)!.reason).toContain('回合上限')
})
it('R13 双方连续四轮没有翻牌时停止推进，恢复时重新计时', () => {
  let s=start(words,4,{seconds:90}).state
  for(let i=0;i<8;i++) {
    const due=words.deadline!(s)!
    s=words.reduce(s,due.seat,due.action,{rand:i,now:due.at}).state
  }
  expect(s.paused).toBe(true)
  expect(words.active(s)).toEqual([])
  expect(words.deadline!(s)).toBeNull()
  expect(words.validate(s,0,{type:'time'},ctx)).toBeTruthy()
  const next=words.reduce(s,1,{type:'resume'},ctx).state
  expect(next.history).toHaveLength(4)
  expect(next.endsAt).toBe(ctx.now+90000)
  expect(words.validate(next,1,{type:'resume'},ctx)).toBeTruthy()
})
it('R16 营地、历史和事件只给本人，明分和终场恢复', () => {
  const s=start(incan,3,{fixed:true}).state
  s.camp=[10,20,30];s.log[0]!.gains=[10,20,30]
  expect(incan.view!(s,1).camp).toEqual([0,20,0])
  expect(incan.view!(s,null).log[0]!.gains).toEqual([0,0,0])
  expect(incan.viewEvents!([{type:'home',bank:s.camp}],1,s)[0]!.bank).toEqual([0,20,0])
  expect(incan.view!({...s,phase:'over'},null).camp).toEqual(s.camp)
  expect(incan.view!({...s,options:{...s.options,openCamp:true}},null).camp).toEqual(s.camp)
})
it('R17 仅靠快照恢复探路记录，目标行动即过期', () => {
  const s=start(love,2,{extVersion:1,xScout:true}).state,i=s.turn
  s.players[i]!.hand=[MAID,PRINCE]
  const next=love.reduce(s,i,{type:'play',card:MAID,scout:true},ctx).state
  expect(love.view!(next,i).scoutPeek).toEqual({viewer:i,target:1-i,round:s.round,card:s.deck.at(-1)})
  for(const seat of [1-i,null])expect(love.view!(next,seat)).not.toHaveProperty('scoutPeek')
  const action=love.ai(love.view!(next,1-i),1-i,'easy',()=>0.5)
  expect(love.reduce(next,1-i,action,ctx).state.scoutPeek).toBeUndefined()
})
it('R19 尚有反对机会时不能提前八百毫秒结算', () => {
  const s=start(cats,3,{},3).state,i=s.turn
  const card=s.hands[i]!.find(c=>!cats.validate(s,i,{type:'play',cards:[c]},ctx))!
  const next=cats.reduce(s,i,{type:'play',cards:[card]},ctx).state
  const due=cats.deadline!(next)!
  expect([2699,2700,3499,3500].map(d=>!cats.validate(next,i,due.action,{rand:1,now:ctx.now+d}))).toEqual([false,false,false,true])
})
it('R23 不限时无轮询，限时启动，解除时清理', async () => {
  const s=start(rummi,2).state
  const spy=vi.spyOn(globalThis,'setInterval')
  const {session,unmount}=mount(Rummi,s,2)
  const before=vi.getTimerCount()
  expect(spy.mock.calls.filter(([,ms])=>ms===250)).toHaveLength(0)
  session.state.dueAt=Date.now()+30000; await nextTick()
  expect(vi.getTimerCount()).toBeGreaterThan(before)
  session.state.dueAt=null; await nextTick()
  expect(vi.getTimerCount()).toBe(before)
  unmount()
})
it('R24 以放炮者为起点，按座次合并一炮双响和三响', async () => {
  const s=start(mahjong,4).state
  const {root,emit}=mount(Mahjong,s,4)
  const next=structuredClone(s)
  const add=(i:number)=>{next.players[i]!.wins++;next.players[i]!.win={from:2,tile:0,tags:[],fan:0,points:1}}
  add(0);add(3);emit([{type:'win'}],next,s);await nextTick()
  expect(root.querySelector('.seal')?.textContent).toContain('北、东 · 一炮双响')
  add(1);emit([{type:'win'}],next,s);await nextTick()
  expect(root.querySelector('.seal')?.textContent).toContain('北、东、南 · 一炮三响')
})
