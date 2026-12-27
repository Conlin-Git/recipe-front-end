import { createInterface } from 'node:readline'
import { GAMES } from '../src/games/catalog'
import { rngFrom } from '../src/games/core/rng'
import { extensionError } from '../src/games/core/extensions'
import { rulesOnly } from '../src/games/social/handZones'
import { Tetris, STEP } from '../src/games/tetris/sim'
import { replayJumps } from '../src/games/jump/rules'
import { speedOf, buildText } from '../src/games/typing/texts'
import { accuracy } from '../src/games/typing/engine'

const engines = import.meta.glob('../src/games/*/engine.ts', { eager: true, import: 'engine' })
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
  const { correct, keys, wrong, seed } = p
  return ['poem', 'code'].includes(d.mode) && [15, 30, 60].includes(d.seconds) &&
    uint(keys) && keys > 0 && uint(wrong) && wrong <= keys && uint(correct) &&
    correct <= keys + (d.mode === 'code' ? 200 : 0) && correct <= buildText(d.mode, seed).length &&
    score === speedOf(d.mode, correct, d.seconds * 1000) && accuracy(p) === d.accuracy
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
  const plan = s => ({ active: engine.active(s), due: engine.deadline?.(s) ?? null })
  if (op === 'plan') return plan(state)
  const ctx = { rand: q.rand, now: q.now }
  const view = (s, i) => engine.view ? engine.view(s, i) : s
  let action = q.action, next
  if (op === 'init') {
    const [min, max] = GAMES.find(g => g.id === kind).players
    if (!Array.isArray(players) || players.length < min || players.length > max) return { error: '开局人数不符' }
    const options = rulesOnly({ ...engine.defaultOptions, ...q.options })
    next = { state: engine.init(players, q.seed, options, q.now), events: [] }
  } else if (op === 'ai') {
    for (let i = 0; i < 3; i++) {
      try {
        action = engine.ai(view(state, seat), seat, i ? 'easy' : q.difficulty, rngFrom(q.aiSeed + i))
        if (!engine.validate(state, seat, action, ctx)) { next = engine.reduce(state, seat, action, ctx); break }
      } catch { /* 与在线会话一样，轻松档重试 */ }
    }
    if (!next) return { error: '暂时无法代打' }
  } else {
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
