import { pick, shuffle } from '../core/rng'
import { range, start, next, round, move, team, type Round, type Move } from '../shared/round'

// 规则册给出了布置方法，但不含单独装盒的任务卡。每份练习配置只改变布线。
export const missions = [
  { name: '蓝线入门', max: 6, y: 0, r: 0, extra: 0 },
  { name: '全频校验', max: 12, y: 0, r: 0, extra: 0 },
  { name: '双色交叉', max: 12, y: 2, r: 1, extra: 0 },
  { name: '未知信号', max: 12, y: 4, r: 3, extra: 1 },
]
export type Wire = { owner: number; rack: number; value: number; known: boolean; cut: boolean }
type Reply = { from: number; own: number; options: number[]; hit: boolean }
export interface State extends Round {
  mission: number
  wires: Wire[]
  lives: number
  marking: boolean
  markers: number[]
  detector: boolean[]
  tools: number[]
  reply: Reply | null
  doubleReport?: boolean
  priority?: number
  returned?: boolean
  /** 猜错时报过、手里还留着的号码（kind），按座位。全桌都听到了 */
  said?: number[][]
}
export const red = (v: number) => v % 10 === 5
export const yellow = (v: number) => v % 10 === 1
export const kind = (v: number) => (yellow(v) ? 13 : red(v) ? 14 : v / 10)
export const tag = (v: number) => (v < 0 ? '?' : red(v) ? '红' : yellow(v) ? '黄' : String(v / 10))
export const left = (s: State, p: number) => s.wires.flatMap((w, i) => (w.owner === p && !w.cut ? [i] : []))
export const isBlue = (v: number) => v > 0 && v % 10 === 0
export function alone(s: State, i: number) {
  const w = s.wires[i]!
  if (w.cut || red(w.value)) return false
  const k = kind(w.value)
  const own = left(s, w.owner).filter((j) => kind(s.wires[j]!.value) === k)
  const total = k === 13 ? missions[s.mission]!.y : 4
  return own.length === total - s.wires.filter((x) => x.cut && kind(x.value) === k).length
}
export const ready = (s: State) => s.tools.filter((t) => s.wires.filter((w) => w.cut && w.value === 10 * t).length >= 2)
export const pair = (own: number, first: number, second = -1) => move('cut', (own * 100 + first) * 100 + second + 1)
export const unpack = (at: number) => [Math.floor(at / 10000), Math.floor(at / 100) % 100, (at % 100) - 1] as const
function moves(s: State, p: number) {
  if (s.reply) return s.reply.options.map((i) => move('answer', i))
  const own = left(s, p),
    list: Move[] = []
  if (s.marking) {
    for (const i of own) if (!s.wires[i]!.known && isBlue(s.wires[i]!.value)) list.push(move('mark', i))
    if (s.doubleReport && s.detector[p] && list.length >= 2) list.push(...list.map(a => move('share', a.at)))
    return list.length ? list : [move('skip')]
  }
  const safe = own.filter((i) => !red(s.wires[i]!.value))
  if (!safe.length) return [move('reveal')]
  const others = s.wires.flatMap((w, i) => (w.owner !== p && !w.cut ? [i] : []))
  if (ready(s).length) for (const j of others) if (!s.wires[j]!.known) list.push(move('probe', j))
  for (const i of safe) {
    if (alone(s, i)) {
      list.push(move('solo', i))
      continue
    }
    for (const [index, j] of others.entries()) {
      list.push(pair(i, j))
      if (!s.detector[p] || s.wires[j]!.known) continue
      // AI 在相邻的未知牌中挑选；手动操作允许同一架上任意两根线。
      const other = others[index + 1]
      if (other !== undefined && s.wires[j]!.rack === s.wires[other]!.rack && !s.wires[other]!.known)
        list.push(pair(i, j, other))
    }
  }
  return list
}
function check(s: State, p: number, a: Move) {
  if (a.cards !== undefined || a.at < 0) return '请选择有效的电线'
  if (a.type === 'cut' && !s.reply && !s.marking) {
    const [i, j, k] = unpack(a.at)
    const w = s.wires[i],
      t = s.wires[j],
      u = s.wires[k]
    if (!w || !t || w.cut || w.owner !== p || red(w.value) || t.cut || t.owner === p || alone(s, i))
      return '选择自己的一根非红线和队友的线'
    if (k !== -1 && (!u || u.cut || u.rack !== t.rack || j === k || !s.detector[p]))
      return '双探测须选择同一牌架上两根不同的线'
    return null
  }
  return moves(s, p).some((x) => x.type === a.type && x.at === a.at) ? null : '当前不能这样行动'
}
/** 这个号码剪掉了一根，手里还有没有就说不准了，不再挂着 */
function hush(s: State, p: number, k: number) {
  if (s.said) s.said[p] = s.said[p]!.filter((v) => v !== k)
}
function resolve(s: State, p: number, own: number, j: number) {
  const wire = s.wires[j]!
  if (red(wire.value)) {
    s.lives = 0
    s.news = '触发红线'
    return
  }
  if (kind(s.wires[own]!.value) === kind(wire.value)) {
    wire.cut = s.wires[own]!.cut = true
    for (const i of [p, wire.owner]) hush(s, i, kind(wire.value))
    s.news = p + 1 + ' 号配对成功 · ' + tag(wire.value)
    if (s.priority != null) {
      s.returned = wire.rack === s.priority
      if (s.returned) { s.lives++; s.news += ' · 优先排引信 +1' }
      delete s.priority
    }
  } else {
    s.lives--
    wire.known = true
    const mine = s.wires[own]!.value
    s.said ??= s.scores.map(() => [])
    if (!s.said[p]!.includes(kind(mine))) s.said[p]!.push(kind(mine))
    s.news = p + 1 + ' 号报 ' + tag(mine) + '，未匹配 · 公开 ' + tag(wire.value) + '，引信前进一格'
  }
}
function rankTarget(s: State, j: number, v: number) {
  const t = s.wires[j]!
  if (t.known) return kind(t.value) === kind(v) ? 100 : -100
  const rack = s.wires.filter((w) => w.rack === t.rack)
  const col = rack.indexOf(t)
  let lo = 10,
    hi = missions[s.mission]!.max * 10
  for (const [i, w] of rack.entries())
    if ((w.known || w.cut) && w.value >= 10) {
      if (i < col) lo = w.value
      // 右边只看紧挨着的那一根，再往右的更大，会把上限放宽
      if (i > col) { hi = w.value; break }
    }
  if (isBlue(v) && (v < lo || v > hi)) return -99
  const guess = lo + ((hi - lo) * (col + 0.5)) / rack.length
  // 他猜错时报过这个号码，手里一定有
  return 12 - Math.abs(guess - v) * 0.16 + (s.said?.[t.owner]?.includes(kind(v)) ? 6 : 0)
}
const game = round<State>({
  defaults: { mission: 0 },
  setup(n, rng, o) {
    const mission = typeof o.mission === 'number' && missions[o.mission] ? o.mission : 0
    const m = missions[mission]!,
      markers: number[] = [],
      pool = range(m.max * 4).map((i) => ((i % m.max) + 1) * 10)
    for (const [count, offset] of [
      [m.y, 1],
      [m.r, 5],
    ] as const) {
      const sample = shuffle(rng, range(11))
        .slice(0, count + m.extra)
        .map((i) => (i + 1) * 10 + offset)
      markers.push(...sample)
      pool.push(...sample.slice(0, count))
    }
    const order = n === 2 ? [0, 1, 0, 1] : n === 3 ? [0, 1, 2, 0] : range(n)
    const deck = shuffle(rng, pool)
    const wires = order.flatMap((owner, rack) =>
      deck
        .filter((_, i) => i % order.length === rack)
        .sort((a, b) => a - b)
        .map((value) => ({ owner, rack, value, known: false, cut: false })),
    )
    return {
      ...start(n, '各选一根蓝线公开号码'),
      wires,
      mission,
      markers: markers.sort((a, b) => a - b),
      lives: n,
      marking: true,
      detector: range(n).map(() => true),
      tools: shuffle(rng, range(m.max))
        .slice(0, n)
        .map((i) => i + 1),
      reply: null,
      ...(o.extVersion === 1 && o.xDoubleReport === true ? { doubleReport: true } : {}),
      ...(o.extVersion === 1 && o.xPriorityRow === true ? { priority: Math.floor(rng() * order.length) } : {}),
    }
  },
  view: (s, p) => ({
    ...s,
    wires: s.wires.map((w) =>
      w.owner === p || w.cut ? w : { ...w, value: !w.known ? -1 : isBlue(w.value) ? w.value : w.value % 10 },
    ),
    reply: s.reply && p === s.turn ? { ...s.reply, own: -1 } : null,
  }),
  check,
  moves,
  apply(s, p, a) {
    if (s.marking) {
      if (a.type === 'share') {
        s.detector[p] = false
        s.wires[a.at]!.known = true
        s.news = '并线报告 · 再公开一根不同的蓝线'
        return
      }
      if (a.type === 'mark') s.wires[a.at]!.known = true
      next(s)
      s.marking = s.turn !== 0
      s.news = s.marking ? '下一位标记一根蓝线' : '开始拆弹 · 留意公开的号码'
      return
    }
    if (a.type === 'probe') {
      const t = ready(s)[0]!
      s.tools.splice(s.tools.indexOf(t), 1)
      s.wires[a.at]!.known = true
      s.news = '装备 ' + t + ' 已使用 · 公开 ' + tag(s.wires[a.at]!.value)
      return
    }
    if (a.type === 'reveal' || a.type === 'solo') {
      const cut = left(s, p).filter((i) => a.type === 'reveal' || kind(s.wires[i]!.value) === kind(s.wires[a.at]!.value))
      for (const i of cut) { s.wires[i]!.cut = true; hush(s, p, kind(s.wires[i]!.value)) }
      s.news = a.type === 'reveal' ? '仅余红线，安全亮出' : '独剪 ' + cut.length + ' 根 ' + tag(s.wires[a.at]!.value)
    } else if (s.reply) {
      const r = s.reply
      resolve(s, r.from, r.own, a.at)
      s.turn = r.from
      s.reply = null
    } else {
      const [i, j, k] = unpack(a.at)
      if (k >= 0) {
        s.detector[p] = false
        const hit = [j, k].filter((x) => kind(s.wires[x]!.value) === kind(s.wires[i]!.value))
        const options = hit.length ? hit : [j, k].filter((x) => !red(s.wires[x]!.value))
        // 单命中、双命中和未命中都私下确认，其他座位只看到相同的等待步骤。
        s.reply = { from: p, own: i, options: options.length ? options : [j, k], hit: !!hit.length }
        s.turn = s.wires[j]!.owner
        s.news = '双探测 · 请队友选择一根回应'
        return
      }
      resolve(s, p, i, j)
    }
    const total = s.wires.filter((w) => w.cut).length
    s.scores.fill(total)
    if (!s.lives) team(s, false, s.news === '触发红线' ? s.news : '引信耗尽')
    else if (total === s.wires.length) team(s, true, '全部牌架已清空，拆弹成功')
    else
      do {
        next(s)
      } while (!left(s, s.turn).length)
  },
  rate(s, _p, a, d) {
    if (a.type === 'solo') return 200
    if (a.type === 'share') return s.markers.length ? -100 : 2
    if (a.type === 'mark') return -Math.abs(s.wires[a.at]!.value - 35)
    if (a.type === 'probe') return d === 'hard' ? 45 : 17
    if (a.type !== 'cut') return 1
    const [i, j, k] = unpack(a.at),
      v = s.wires[i]!.value
    const score = rankTarget(s, j, v) + (s.priority === s.wires[j]!.rack ? 1 : 0)
    return k < 0 ? score : Math.max(score, rankTarget(s, k, v)) + 4
  },
})

/** 号码已经公开、和自己这根明摆着不符：剪下去只会白掉一格引信 */
const mismatched = (s: State, a: Move) => {
  const [i, j, k] = unpack(a.at)
  return a.type === 'cut' && k < 0 && s.wires[j]!.known && kind(s.wires[j]!.value) !== kind(s.wires[i]!.value)
}
export const engine: typeof game = {
  ...game,
  // 轻松档是全队的队友，可以猜错，不能跟桌上写明的号码对着干
  ai(s, seat, difficulty, rng) {
    if (difficulty !== 'easy') return game.ai(s, seat, difficulty, rng)
    const list = moves(s, seat), sane = list.filter((a) => !mismatched(s, a))
    return pick(rng, sane.length ? sane : list)
  },
}
