// 只记录实际执行的输入。数组下标为序号，时间差按 5 ms 的模拟步长编码，掉线补发的垃圾行按批次校验。
import { holeOf } from './net'
import { STEP, Tetris, type Input, type Key } from './sim'
const keys: Key[] = ['left', 'right', 'soft', 'hard', 'cw', 'ccw', 'hold']
const MAX_LEN = 80_000
export class DuelLog {
  private at = 0
  private data = ''
  private full = false
  constructor(game: Tetris, saved?: string | null) {
    this.at = game.time
    if (typeof saved === 'string' && saved.length <= MAX_LEN) this.data = saved
    else if (game.time) this.full = true
    game.onInput = (e: Input, time: number) => {
      if (this.full) return
      const dt = (time - this.at) / STEP
      this.at = time
      const code = 'key' in e ? keys.indexOf(e.key) * 2 + Number(e.down) : e.sync ? 15 : 14
      const record = (dt * 16 + code).toString(36) + ('junk' in e ? ':' + e.seq + ':' + e.junk : '') + '.'
      if (this.data.length + record.length > MAX_LEN) this.full = true
      else this.data += record
    }
  }
  save() { return this.full ? null : this.data }
  // 每次存档另记最后一次输入的时刻，避免刷新后首个按键的时间差缩短。
  cursor() { return this.at }
  resume(at: number) { this.at = at }
}
type Batch = { t: number; lines: number }
export interface Audit { out: Batch[]; received: (Batch & { seq: number; sync: boolean })[]; ms: number }
export function replayDuel(s: { seed: number; holdWait?: number; preview?: number }, seat: number, ms: number, input: unknown) {
  if (typeof input !== 'string' || input.length > MAX_LEN || ms % STEP || ms > 7_200_000) return null
  const game = new Tetris(s.seed, true, s)
  const audit: Audit = { out: [], received: [], ms }
  game.onAttack = (lines, t) => { audit.out.push({ t, lines }) }
  let t = 0
  const records = input.split('.')
  if (records.pop() !== '' || records.length > 30_000) return null
  for (const record of records) {
    const [code, batch, size, extra] = record.split(':')
    if (!code || !/^[0-9a-z]+$/.test(code) || extra !== undefined) return null
    const packed = parseInt(code, 36)
    const id = packed % 16
    t += Math.floor(packed / 16) * STEP
    if (!Number.isSafeInteger(t) || t < STEP || t > ms || game.dead) return null
    // 逐时间片推进，避免长局把所有输入和清行快照同时留在内存中。
    if (game.time + STEP < t) { game.advance(t - STEP); game.drain() }
    if (game.dead) return null
    if (id < 14) {
      if (batch !== undefined) return null
      game.input({ t, key: keys[Math.floor(id / 2)]!, down: !!(id % 2) })
    } else {
      const seq = Number(batch), lines = Number(size)
      if (!Number.isInteger(seq) || seq < 1 || seq > 2500 || !Number.isInteger(lines) || lines < 1 || lines > 10000 || audit.received.length >= 2500) return null
      audit.received.push({ t, seq, lines, sync: id === 15 })
      game.input({ t, junk: lines, hole: holeOf(s.seed, seat, seq) })
    }
  }
  game.advance(ms)
  return game.time === ms ? { game, audit } : null
}
// 快照补发可以合并多批，直达包可以乱序。允许在途消息，但不接受凭空产生、重复或被长期忽略的攻击。
export const consistent = (recipient: Audit, sender: Audit) => crossCheck(recipient, sender) === 'ok'
/** missed：收到的都对得上，只是有几批一直没收到。断线、切后台会这样，只对漏收的一方有利；其余对不上的一律 bad */
export function crossCheck(recipient: Audit, sender: Audit): 'ok' | 'missed' | 'bad' {
  const seen = new Set<number>()
  let floor = 0
  for (const { seq, lines, t, sync } of recipient.received) {
    if (seq > sender.out.length || seq <= floor || (!sync && seen.has(seq))) return 'bad'
    let n = 0
    for (let i = sync ? floor + 1 : seq; i <= seq; i++) {
      if (seen.has(i)) continue
      const attack = sender.out[i - 1]!
      if (attack.t > t + 1500) return 'bad'
      n += attack.lines
      seen.add(i)
    }
    if (sync) floor = seq
    if (n !== lines) return 'bad'
  }
  return sender.out.every((b, i) => seen.has(i + 1) || b.t + 1500 > recipient.ms) ? 'ok' : 'missed'
}
