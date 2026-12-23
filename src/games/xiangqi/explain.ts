import type { Explained } from '../core/registry'
import type { Seat } from '../core/types'
import { VALUE } from './ai'
import { sideAt, type XiangqiAction, type XiangqiState } from './engine'
import { atHome, between, BISHOP, CANNON, checkers, colOf, fromOf, GUARD, HORSE, inCheck, KING, kingAt, legalMoves, moved, nameOf, notation, PAWN, ROOK, rowOf, sideOf, toOf, type Board, type Side } from './rules'

const worth = (piece: number, at: number) => VALUE[Math.abs(piece)]! * (Math.abs(piece) === PAWN && !atHome(at, sideOf(piece)) ? 2 : 1)

/** side 现在能划算地吃到哪些子：没有保护的，或者用小子换大子的。只算值得一提的 */
function loot(b: Board, side: Side): Map<number, number> {
  const out = new Map<number, number>()
  for (const move of legalMoves(b, side)) {
    const from = fromOf(move), to = toOf(move)
    if (!b[to] || out.has(to) || worth(b[to]!, to) < 200) continue
    if (worth(b[to]!, to) > worth(b[from]!, from) + 60 || !legalMoves(moved(b, from, to), -side as Side).some((m) => toOf(m) === to)) out.set(to, from)
  }
  return out
}

/** 应将的办法 */
function rescue(b: Board, side: Side, from: number, to: number): string {
  const by = checkers(b, side), piece = b[from]!, first = by[0], king = kingAt(b, side)
  if (by.includes(to)) return `吃掉正在将军的${nameOf(b[to]!)}，危机解除`
  if (Math.abs(piece) === KING) return `${nameOf(piece)}挪开，躲过将军`
  if (first !== undefined && Math.abs(b[first]!) === CANNON && between(b, first, king) === 1 && between(moved(b, from, to), first, king) === 0) return '撤掉炮架，对方的炮就打不着了'
  if (first !== undefined && Math.abs(b[first]!) === HORSE) return '别住对方的马腿，化解将军'
  return '垫在中间，挡住将军'
}

/** 没有吃子、没有将军时，这步棋在做什么 */
function plan(b: Board, side: Side, from: number, to: number, early: boolean): string {
  const piece = b[from]!, kind = Math.abs(piece), name = nameOf(piece), king = side > 0 ? '帅' : '将', home = early && rowOf(from) === (side > 0 ? 9 : 0)
  if (kind === CANNON && colOf(to) === 4 && colOf(from) !== 4) return `炮架中路，盯着对方的中${side > 0 ? '卒' : '兵'}`
  if (kind === ROOK && home) return '尽早出车，让最强的子上阵'
  if (kind === HORSE && home) return colOf(to) > 1 && colOf(to) < 7 ? '跳马出动，顺便看住中路' : '跳边马，给别的子让路'
  if (kind === PAWN) {
    if (atHome(from, side)) return atHome(to, side) ? `挺${name}开路，给后面的马让出位置` : `${name}过了河就能横走，威力翻倍`
    return `${name}继续逼近九宫`
  }
  if (kind === GUARD || kind === BISHOP) return colOf(to) === 4 ? `补厚中路，护住${king}` : `调整${king}身边的防守`
  if (kind === KING) return `${king}换个位置，避开正面的压力`
  if (!atHome(to, side) && atHome(from, side)) return `${name}压到对方半场，寻找机会`
  return '调整位置，让子力更灵活'
}

/** 对方吃回来以后，自己还能再吃回去，而且总账不亏 */
function backed(next: Board, side: Side, to: number, gain: number): boolean {
  const foe = -side as Side
  return legalMoves(next, foe).filter((m) => toOf(m) === to).every((m) => gain + worth(next[fromOf(m)]!, to) >= -60 && legalMoves(moved(next, fromOf(m), to), side).some((k) => toOf(k) === to))
}

function purpose(b: Board, side: Side, from: number, to: number, early: boolean): string {
  const foe = -side as Side, next = moved(b, from, to), piece = b[from]!, taken = b[to]!, name = nameOf(piece), check = inCheck(next, foe)
  if (!legalMoves(next, foe).length) return check ? '对方没有任何办法解将，直接获胜' : '对方一个能走的子都没有了，困毙也算赢'
  if (inCheck(b, side)) return rescue(b, side, from, to)
  const mine = loot(b, foe), after = loot(next, foe)
  if (taken) {
    const back = legalMoves(next, foe).some((m) => toOf(m) === to)
    if (!back) return '这个子没有保护，白吃'
    const gap = worth(taken, to) - worth(piece, from)
    return gap > 60 ? '用小子换大子，划算' : gap >= -60 ? '子力相当，换掉它简化局面' : backed(next, side, to, gap) ? '有自己的子撑着，对方不敢吃回来' : '舍得弃子，换来进攻的机会'
  }
  const known = loot(b, side), prey = [...loot(next, side).keys()].filter((at) => !known.has(at)).sort((x, y) => worth(next[y]!, y) - worth(next[x]!, x)).map((at) => next[at]!)
  if (check) {
    if (checkers(next, foe).length > 1) return '两个子同时将军，对方只能动将帅'
    return prey.length && Math.abs(prey[0]!) >= HORSE && Math.abs(prey[0]!) !== PAWN ? `将军的同时还盯着对方的${nameOf(prey[0]!)}，有机会抽吃` : '逼对方先应将，抢到先手'
  }
  if (mine.has(from) && !after.has(to)) return `${name}被对方的${nameOf(b[mine.get(from)!]!)}盯上了，先躲开`
  const saved = [...mine.keys()].find((at) => at !== from && !after.has(at))
  if (saved !== undefined) return `护住被盯上的${nameOf(b[saved]!)}`
  if (prey.length && !after.has(to)) return `盯住对方的${nameOf(prey[0]!)}，下一步就能吃`
  return plan(b, side, from, to, early)
}

export function explain(s: XiangqiState, seat: Seat, a: XiangqiAction): Explained {
  if (a.type === 'resign') return { text: '认输', why: '局面已经无法挽回' }
  if (a.type === 'offer') return { text: '提出和棋', why: '对方同意就算平局，不同意就接着下', targets: ['.xq [data-act="offer"]'] }
  if (a.type === 'answer') return a.accept ? { text: '同意和棋', why: '再下去未必更好，握手言和', targets: ['.xq [data-act="accept"]'] } : { text: '不同意和棋，继续下', why: '局面还有机会，不必现在就和', targets: ['.xq [data-act="decline"]'] }
  const { from, to } = a, b = s.board, side = sideAt(s, seat), foe = -side as Side
  const next = moved(b, from, to), taken = b[to]!, stuck = !legalMoves(next, foe).length, check = inCheck(next, foe)
  const parts = [notation(b, from, to)]
  if (taken) parts.push(`吃掉对方的${nameOf(taken)}`)
  if (stuck) parts.push(check ? '绝杀' : '困毙对方')
  else if (check) parts.push(checkers(next, foe).length > 1 ? '双将' : '将军')
  return { text: parts.join('，'), why: purpose(b, side, from, to, s.moves.length < 24), targets: [`.xq [data-at="${from}"]`, `.xq [data-at="${to}"]`] }
}
