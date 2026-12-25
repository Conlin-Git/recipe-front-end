/** 全能掌机：按后缀与文件头认主机、键位不冲突、按键包新旧互通。 */
import { describe, expect, it } from 'vitest'
import { BUTTONS, gamepadButtons, identify, isSystem, maskOf, packInput, readInput, remoteKeys, SYSTEM_LIST, SYSTEMS } from '../../src/games/nes/systems'

const nes = () => { const b = new Uint8Array(24592); b.set([0x4e, 0x45, 0x53, 0x1a]); return b }
const gba = () => { const b = new Uint8Array(1024); b[0xb2] = 0x96; return b }

describe('认卡带', () => {
  it('后缀大小写都行，三种主机各归各位', () => {
    expect(identify('a.NES', nes())).toEqual({ system: 'fc' })
    expect(identify('马力欧.v1.gba', gba())).toEqual({ system: 'gba' })
    for (const name of ['x.sfc', 'x.smc']) for (const extra of [0, 512]) expect(identify(name, new Uint8Array(512 * 1024 + extra))).toEqual({ system: 'sfc' })
  })
  it('改了后缀、内容不对、大小不合理、不认识的后缀都挡住并说明原因', () => {
    for (const [name, bytes] of [['a.nes', gba()], ['a.gba', nes()], ['a.gba', new Uint8Array(10)], ['a.sfc', new Uint8Array(1000)], ['a.sfc', new Uint8Array(33000)], ['a.nes', new Uint8Array(0)]] as const) expect(identify(name, bytes)).toHaveProperty('error')
    expect(identify('a.zip', nes())).toEqual({ error: '只支持 .nes、.gba、.sfc、.smc 卡带文件' })
    expect(identify('没有后缀', nes())).toHaveProperty('error')
    expect(identify('a.nes', new Uint8Array(5 * 1024 * 1024))).toEqual({ error: '文件太大，不像是 FC 卡带' })
  })
})

describe('按键', () => {
  it('前 8 位顺序固定，新旧版本才能互通', () => { expect(BUTTONS.slice(0, 8)).toEqual(['a', 'b', 'select', 'start', 'up', 'down', 'left', 'right']) })
  it('同屏双人的键位互不冲突，每台主机该有的键都有', () => {
    for (const s of SYSTEM_LIST) {
      const all = [...Object.values(s.keys[1]), ...Object.values(s.keys[2] ?? {})]
      expect(new Set(all).size, s.id).toBe(all.length)
      expect(!!s.keys[2]).toBe(s.two)
      expect(Object.keys(s.keys[1])).toHaveLength({ fc: 8, gba: 10, sfc: 12 }[s.id])
    }
  })
  it('远程 2P 的键盘：左手区和方向键都认', () => {
    const fc = remoteKeys('fc'), sfc = remoteKeys('sfc')
    expect([fc.KeyW, fc.ArrowUp, fc.KeyK, fc.KeyO, fc.Enter, fc.KeyQ]).toEqual(['up', 'up', 'a', 'a', 'start', 'select'])
    expect([sfc.KeyJ, sfc.KeyK, sfc.KeyI, sfc.KeyL, sfc.KeyQ, sfc.KeyE, sfc.Backspace]).toEqual(['y', 'b', 'x', 'a', 'l', 'r', 'select'])
    for (const s of SYSTEM_LIST) expect(Object.keys(remoteKeys(s.id)).filter((c) => !/^(Key[A-Z]|Arrow|Enter|Backspace|Comma|Period|Slash|Semicolon)/.test(c))).toEqual([])
  })
  it('手柄按位置对应：SFC 四键齐全，FC 只有 A / B', () => {
    const on = (...ids: number[]) => (i: number) => ids.includes(i)
    expect(gamepadButtons('sfc', on(0, 1, 2, 3, 4, 5), 0, 0)).toEqual(['b', 'a', 'y', 'x', 'l', 'r'])
    expect(gamepadButtons('fc', on(0, 4), -0.9, 0.9)).toEqual(['a', 'down', 'left'])
  })
  it('按键包：12 个键都能往返；旧版 5 字节的包能读，旧版房主读新包时 FC 的键也对', () => {
    const mask = maskOf(['a', 'right', 'x', 'r'])
    expect(readInput(packInput(70000, mask).buffer)).toEqual({ seq: 70000, mask })
    const old = new ArrayBuffer(5); new DataView(old).setUint32(0, 9); new DataView(old).setUint8(4, 0b10000001)
    expect(readInput(old)).toEqual({ seq: 9, mask: maskOf(['a', 'right']) })
    expect(new DataView(packInput(1, maskOf(['b', 'start'])).buffer).getUint8(4)).toBe(maskOf(['b', 'start']))
    expect(readInput(new ArrayBuffer(3))).toBeNull()
  })
  it('只认这三种机种：对象自带的名字、残缺内容都不算', () => {
    expect(['fc', 'gba', 'sfc'].every(isSystem)).toBe(true)
    for (const odd of ['constructor', 'toString', '__proto__', 'hasOwnProperty', '', 'FC', null, undefined, 1, {}, ['fc']]) expect(isSystem(odd), String(odd)).toBe(false)
  })
  it('画布是原生分辨率的整数倍', () => {
    const native = { fc: [256, 240], gba: [240, 160], sfc: [256, 224] } as const
    for (const [id, [w, h]] of Object.entries(native)) { const s = SYSTEMS[id as 'fc']; expect(s.width / w).toBe(s.height / h); expect(Number.isInteger(s.width / w)).toBe(true) }
  })
})
