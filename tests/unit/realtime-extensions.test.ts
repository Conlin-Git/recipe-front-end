import { describe, expect, it } from 'vitest'
import { Tetris } from '../../src/games/tetris/sim'
import { engine } from '../../src/games/tetris/engine'
import { JumpChallenge, replayJumps } from '../../src/games/jump/rules'
import { PracticeClock } from '../../src/games/nes/practice'
import { WatchSync } from '../../src/games/watch/sync'
import type { RoomConnection } from '../../src/games/core/connection'
import { rngFrom } from '../../src/games/core/rng'

const ext = { extVersion: 1 }
describe('实时练习与共看', () => {
  it('短预览不改出块次序，冷却保留在快照里，失败输入不消耗', () => {
    const rules = engine.init([],12,{...ext,xPreview:1,xHoldWait:1},0)
    const classic = new Tetris(12)
    const g = new Tetris(12,false,rules)
    expect(g.next).toEqual(classic.next.slice(0,1))
    const play = (game:Tetris,key:'hold'|'hard') => {
      game.input({ t:game.time,key,down:true })
      game.advance(game.time+40)
      return game.drain().map(e=>e.type)
    }
    expect(play(g,'hold')).toContain('hold')
    expect(play(g,'hold')).not.toContain('hold')
    play(g,'hard')
    const loaded = Tetris.load(JSON.parse(JSON.stringify(g.save())))!
    expect(loaded.cooldown).toBe(1)
    expect(play(loaded,'hold')).not.toContain('hold')
    expect(loaded.cooldown).toBe(1)
    play(loaded,'hard')
    expect(play(loaded,'hold')).toContain('hold')
    expect(engine.init([],12,{xPreview:1,xHoldWait:1},0).preview).toBeUndefined()
  })
  it('环形边界计入命中，错过目标用券保留连击，落回原台不扣券', () => {
    const opts={...ext,xRingEvery:3,xComboSave:1}
    const challenge=new JumpChallenge(opts)
    challenge.land(0,40,0)
    challenge.land(0,40,1)
    expect(challenge.ring).toBe(true)
    challenge.chosen=true
    expect(challenge.land(0,40,2)).toMatchObject({gain:1,combo:2})
    expect(challenge.tickets).toBe(0)
    expect(challenge.land(0,40,2).gain).toBe(6)
    for(const n of [20,30]) {
      challenge.target=3
      expect(challenge.land(n,40,0).perfect).toBe(true)
    }
    expect(replayJumps(rngFrom(2),[0,150],opts,[false,false])).toBe(2)
  })
  it('练习按前台时间计时，暂停不计，读档不回拨，最多五段', () => {
    const t=new PracticeClock({...ext,xPracticeMin:3,xSplits:true})
    t.tick(0,true)
    t.tick(40000,false)
    t.split()
    t.tick(60000,true)
    expect(t.remaining).toBe(140000)
    t.loaded=true
    t.tick(70000,true)
    t.split()
    expect(t.laps[1]).toEqual({at:50000,delta:10000,loaded:true})
    for(let i=0;i<10;i++)t.split()
    expect(t.laps).toHaveLength(5)
    expect(t.tick(200000,true)).toBe(true)
    expect(t.tick(220000,true)).toBe(false)
    t.reset()
    expect(t.remaining).toBe(180000)
    expect(t.laps).toHaveLength(0)
    expect(new PracticeClock({...ext,xSplits:true}).splits).toBe(false)
  })
  it('回看不早于 0 秒并保留暂停状态，书签去重、限额，换源清空', () => {
    const sync=new WatchSync(null,{...ext,xBookmarks:3,xLeadSec:5})
    sync.update({source:{kind:'file',name:'film',size:2}})
    for(const at of [3,3,16,22,35])sync.mark(at,90)
    expect(sync.state.bookmarks).toEqual([3,16,22])
    sync.revisit(3,true)
    expect(sync.state).toMatchObject({position:0,paused:true})
    sync.remove(3)
    sync.update({source:{kind:'share',by:'host'}})
    expect(sync.state.bookmarks).toEqual([])
    expect(sync.available(90)).toBe(false)
  })
  it('访客更新进度不篡改房主书签，旧版本不能带回旧片源', () => {
    let receive!: (data:unknown,from:string)=>void
    const conn={now:()=>0,room:{info:{host:'owner'}},isHost:false,relay(){},on(){return ()=>{}},onRelay(_c:string,cb:typeof receive){receive=cb;return ()=>{}}}
    const s=new WatchSync(conn as unknown as RoomConnection,{...ext,xBookmarks:3})
    const state={...s.state,source:{kind:'file',name:'a',size:42},rev:2,bookmarkRev:2,bookmarks:[3]}
    receive({k:'state',state},'owner')
    receive({k:'state',state:{...state,rev:3,position:5,bookmarks:[99]}},'guest')
    s.mark(6,10);s.remove(3)
    expect(s.state.bookmarks).toEqual([3])
    receive({k:'state',state:{...state,rev:4,bookmarkRev:3,bookmarks:[],source:null}},'owner')
    receive({k:'state',state},'owner')
    expect(s.state.source).toBeNull()
  })
})
