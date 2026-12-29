import { createInterface } from 'node:readline'
import { soupTable, soupAction } from './party-judge.js'
import { GAMES } from '../src/games/catalog'
import { rngFrom } from '../src/games/core/rng'
import { extensionError } from '../src/games/core/extensions'
import { rulesOnly } from '../src/games/social/handZones'
import { Tetris, STEP } from '../src/games/tetris/sim'
import { replayJumps } from '../src/games/jump/rules'
import { speedOf, topSpeed, buildText } from '../src/games/typing/texts'
import { blankReceipt, replayEdits } from '../src/games/typing/proof'
import { accuracy } from '../src/games/typing/engine'

const engines = import.meta.glob('../src/games/*/engine.ts', { eager: true, import: 'engine' })
// 牌友多久出手由各游戏自己定：要看完演出的慢一点，一起暗选的快一点
const paces = import.meta.glob(['../src/games/*/index.ts', '!../src/games/{codenames,undercover,soup,draw,watch,nes,wheel,jump,typing,tetris}/index.ts'], { eager: true, import: 'default' })
const paceOf = (kind, state) => {
  try { const ms = paces[`../src/games/${kind}/index.ts`]?.aiDelay?.(state); return Number.isFinite(ms) ? { pace: ms } : {} } catch { return {} }
}
const uint = n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff
const keys = new Set(['left', 'right', 'soft', 'hard', 'cw', 'ccw', 'hold'])

function blocks({ seed, moves }, { ms, lines, level }, score) {
  if (!Array.isArray(moves) || moves.length > 12000 || !uint(ms) || ms > 14400000 || ms % STEP) return false
  const sim = new Tetris(seed)
  let last = 0
  for (const [t, key, down] of moves) {
    if (!uint(t) || t < STEP || t % STEP || t < last || t > ms || !keys.has(key) || typeof down !== 'boolean') return false
    // 同一步的按键要一起入队，不能先推进到该步。
    if (t !== last) { sim.advance(t - STEP); sim.events.length = 0 }
    if (sim.dead) return false
    sim.input({ t, key, down })
    last = t
  }
  sim.advance(ms)
  return sim.time === ms && sim.lines === lines && sim.level === level && Math.min(sim.score, 5000000) === score
}

function typing(p, d, score) {
  if (!['poem', 'code'].includes(d.mode) || ![15, 30, 60].includes(d.seconds)) return false
  const elapsed = d.seconds * 1000
  const r = replayEdits(buildText(d.mode, p.seed), blankReceipt(), p.edits, elapsed)
  return !!r && r.keys > 0 && r.correct === p.correct && r.keys === p.keys && r.wrong === p.wrong &&
    score <= topSpeed(d.mode) && score === speedOf(d.mode, r.correct, elapsed) && accuracy(r) === d.accuracy
}

function verify({ kind, proof: p, score, won, detail: d }, engine) {
  if (!p || !d || !uint(p.seed)) return false
  // 扩展战报留在本桌，不能用不同玩法刷新经典成绩。
  if (Object.keys(p.options ?? {}).some(k => k === 'extVersion' || /^x[A-Z]/.test(k))) return false
  if (kind === 'jump') return !won && Array.isArray(p.distances) && p.distances.length === d.jumps &&
    replayJumps(rngFrom(p.seed), p.distances) === score
  if (kind === 'tetris') return !won && blocks(p, d, score)
  if (kind === 'typing') return !won && typing(p, d, score)
  const { seat, players, log, startedAt, options, seed } = p
  const [min, max] = GAMES.find(g => g.id === kind).players
  if (!Array.isArray(players) || players.length < min || players.length > max || d.players !== players.length ||
      !uint(seat) || seat >= players.length || players.some((k, i) => k !== (seat === i ? 'human' : 'ai')) ||
      !Number.isSafeInteger(startedAt) || !Array.isArray(log) || !log.length || log.length > 5000) return false
  const lineup = players.map((kind, seat) => ({ seat, kind, name: String(seat) }))
  let state = engine.init(lineup, seed, rulesOnly({ ...engine.defaultOptions, ...options }), startedAt)
  let last = startedAt
  for (const entry of log) {
    if (!uint(entry.seat) || entry.seat >= players.length || !uint(entry.rand) ||
        !Number.isSafeInteger(entry.now) || entry.now < last || engine.result(state) ||
        engine.validate(state, entry.seat, entry.action, entry)) return false
    state = engine.reduce(state, entry.seat, entry.action, entry).state
    last = entry.now
  }
  const r = engine.result(state)
  return !!r && score === Math.round(r.scores?.[seat] ?? 0) &&
    won === (r.winners.includes(seat) && (r.cooperative || players.length === 1 || r.winners.length < players.length))
}

function rule(q) {
  const { kind, op, seat, state, players } = q
  const engine = engines[`../src/games/${kind}/engine.ts`]
  if (op === 'options' || op === 'init') {
    const error = extensionError(kind, q.options ?? {}, engine?.defaultOptions ?? {})
    if (error) return { error }
    if ((kind === 'jump' || kind === 'nes') && q.options?.extVersion) return { error: '此扩展仅限单人练习' }
    if (op === 'options') return { valid: true }
  }
  if (op === 'verify') return { valid: verify(q, engine) }
  const plan = s => kind === 'undercover' && s.phase === 'deal'
    ? { active: [], due: { at: 0, seat: 0, action: { type: 'deal' } } }
    : { active: engine.active(s), due: engine.deadline?.(s) ?? null, ...paceOf(kind, s) }
  if (op === 'plan') return plan(state)
  const ctx = { rand: q.rand, now: q.now }
  const view = (s, i) => engine.view ? engine.view(s, i) : s
  let action = q.action, next
  if (op === 'restore') {
    // 仅服务端持久化日志可用此入口。复用开局逻辑与已判定的动作，hub 再比对原局面的指纹。
    let restored = state
    if (restored == null) {
      restored = rule({ ...q, op: 'init' }).state
      for (const entry of q.log) restored = engine.reduce(restored, entry.seat, entry.action, entry).state
    }
    next = { state: restored, events: [] }
  } else if (op === 'init') {
    const [min, max] = GAMES.find(g => g.id === kind).players
    if (!Array.isArray(players) || players.length < min || players.length > max) return { error: '开局人数不符' }
    const options = rulesOnly({ ...engine.defaultOptions, ...q.options })
    next = { state: engine.init(players, q.seed, options, q.now), events: [] }
    if (kind === 'tetris' && players.length === 2) next.state.verified = true
    if (kind === 'soup') Object.assign(next.state, soupTable())
    if (kind === 'typing') next.state.verified = true
  } else if (op === 'ai') {
    for (let i = 0; i < 3; i++) {
      try {
        action = engine.ai(view(state, seat), seat, i ? 'easy' : q.difficulty, rngFrom(q.aiSeed + i))
        // 方块没有代打。座位换成了 AI，说明人是被请出去的，不是自己离开
        if (kind === 'tetris' && players[seat]?.kind === 'ai') action = { ...action, ousted: true }
        if (!engine.validate(state, seat, action, ctx)) { next = engine.reduce(state, seat, action, ctx); break }
      } catch { /* 与在线会话一样，轻松档重试 */ }
    }
    if (!next) return { error: '暂时无法代打' }
  } else {
    if (kind === 'undercover' && (action?.type === 'words' || (state.phase === 'deal' && op !== 'due'))) return { error: '联机由裁判发词' }
    if (kind === 'tetris' && action?.ousted !== undefined) return { error: '动作格式不正确' }
    if (kind === 'soup' && !(action = soupAction(state, action))) return { error: '请重新选择当前题库中的题目或检查提问格式' }
    const error = engine.validate(state, seat, action, ctx)
    if (error) return { error }
    next = engine.reduce(state, seat, action, ctx)
  }
  const s = next.state, events = next.events, result = engine.result(s)
  const pack = i => ({ state: view(s, i), events: engine.viewEvents ? engine.viewEvents(events, i, s) : events })
  const views = engine.view ? Object.fromEntries([...players.map(p => [p.seat, pack(p.seat)]), ['spec', pack(null)]]) : null
  return { state: s, events: views ? [] : events, result, views, action, ...(!result && plan(s)) }
}

for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  try { process.stdout.write(JSON.stringify(rule(JSON.parse(line))) + '\n') }
  catch { process.stdout.write('{"error":"操作格式不正确"}\n') }
}
