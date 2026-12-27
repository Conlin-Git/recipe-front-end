/** 双城奇观的引擎入口：校验、执行、脱敏、结果。规则本体在 rules.ts。 */
import type { GameEngine, Seat } from '../core/types'
import { chooseMove } from './ai'
import { cardOf, WONDER_CAP } from './data'
import { apply, builtTotal, cardQuote, cloneState, isOpen, newGame, other, razeTargets, scoresOf, statsOf, wonderQuote, type DuelAction, type DuelOptions, type DuelState } from './rules'

const int = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x)
const PHASE_HINT = { draft: '现在是选奇迹的环节', play: '现在要从牌阵里拿一张牌', token: '先选一个发展标记', library: '先从抽出的发展标记里选一个', raze: '先选要毁掉的建筑', revive: '先从弃牌里选一张建造', first: '先决定这个时代谁先手', over: '对局已经结束' } as const

function validate(s: DuelState, seat: Seat, action: DuelAction): string | null {
  if (s.phase === 'over') return PHASE_HINT.over
  if (seat !== s.turn) return '还没轮到你'
  const a = action as unknown as Record<string, unknown> | null
  if (!a || typeof a !== 'object' || Array.isArray(a) || typeof a.type !== 'string') return '动作格式不正确'
  const wrong = PHASE_HINT[s.phase]
  switch (a.type) {
    case 'pick': return s.phase !== 'draft' ? wrong : int(a.wonder) && s.draft.offer.includes(a.wonder) ? null : '这座奇迹不在可选的里面'
    case 'first': return s.phase !== 'first' ? wrong : a.seat === 0 || a.seat === 1 ? null : '请选择先手的一方'
    case 'token':
      if (s.phase === 'library') return int(a.token) && s.drawn.includes(a.token) ? null : '只能从抽出的发展标记里选'
      return s.phase !== 'token' ? wrong : int(a.token) && s.tokens.includes(a.token) ? null : '这个发展标记不在盘上'
    case 'raze': return s.phase !== 'raze' ? wrong : int(a.card) && razeTargets(s, seat, s.razing ?? 'brown').includes(a.card) ? null : '请选对手城里可以毁掉的那类建筑'
    case 'revive': return s.phase !== 'revive' ? wrong : int(a.card) && s.discard.includes(a.card) ? null : '弃牌里没有这张'
    case 'build': case 'sell': case 'wonder': {
      if (s.phase !== 'play') return wrong
      if (!int(a.slot) || a.slot < 0 || a.slot >= s.board.length || !s.board[a.slot]) return '请选牌阵里的一张牌'
      if (!isOpen(s, a.slot)) return '这张牌还被别的牌压着'
      if (a.type === 'sell') return a.order === undefined || (a.order === true && s.cities[seat]!.order === false) ? null : '不能再存备料单'
      if (a.save !== undefined && (a.save !== true || !s.cities[seat]!.order)) return '没有备料单'
      const city = s.cities[seat]!, mine = statsOf(city), rival = statsOf(s.cities[other(seat)]!)
      if (a.type === 'build') {
        const id = s.board[a.slot]!.card
        if (id === null) return '这张牌还没翻开'
        const q = cardQuote(city, mine, rival, cardOf(id), a.save)
        return q.total > city.coins ? `要付 ${q.total} 金，还差 ${q.total - city.coins} 金` : null
      }
      const w = int(a.wonder) ? city.wonders.find((x) => x.id === a.wonder) : undefined
      if (!w) return '这不是你的奇迹'
      if (w.under !== null) return '这座奇迹已经建成'
      if (builtTotal(s) >= WONDER_CAP) return `双方已经建成 ${WONDER_CAP} 座奇迹，剩下的作废`
      const q = wonderQuote(city, mine, rival, w.id, a.save)
      return q.total > city.coins ? `要付 ${q.total} 金，还差 ${q.total - city.coins} 金` : null
    }
    default: return '没有这种操作'
  }
}

export const REASON = { military: '军事胜利：冲突标记推到了对方首都', science: '科技胜利：集齐 6 种不同的科技符号', civil: '文明胜利：三个时代结束，总分更高' } as const

export const engine: GameEngine<DuelState, DuelAction, DuelOptions> = {
  defaultOptions: {},
  init: (_players, seed, options) => newGame(seed, options),
  active: (s) => (s.phase === 'over' ? [] : [s.turn]),
  validate,
  reduce(state, seat, action, ctx) {
    const s = cloneState(state)
    const events = apply(s, seat, action, ctx.rand)
    return { state: s, events }
  },
  result(s) {
    if (!s.end) return null
    const { how, winner } = s.end, scores = scoresOf(s)
    // 外壳先排赢家再排分数，提前获胜时即使分数更低也在前面，这里如实给出当时的分数
    if (winner === null) return { winners: [0, 1], scores, reason: '三个时代结束，总分和民政分都相同，平局' }
    const level = how === 'civil' && scores[0] === scores[1]
    return { winners: [winner], scores, reason: level ? '文明胜利：总分相同，民政建筑的分数更高' : `${REASON[how]}${how === 'civil' ? '' : '，立刻获胜，不比分数'}` }
  },
  ai: chooseMove,
  /** 背面牌的内容、大图书馆抽到的标记不下发；去掉的牌根本不在状态里 */
  view: (s, seat) => ({
    ...s,
    board: s.board.map((b) => (b && !b.up ? { card: null, up: false } : b)),
    drawn: seat !== null && seat === s.turn ? s.drawn : [],
  }),
  score: (s, seat) => scoresOf(s)[seat]!,
}
