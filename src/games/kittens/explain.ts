import type { Explained, Summary } from '../core/registry'
import type { Seat } from '../core/types'
import { isBomb, type Kind, kindOf, nameOf } from './data'
import { attackTurns, bombOdds, type KittensAction, type KittensState, type Move, moveOf, nextAlive, type Pending, standing } from './rules'

export const MOVE_NAMES: Record<Move, string> = { attack: '攻击', favor: '索取', shuffle: '洗牌', skip: '跳过', future: '透视未来', pair: '两张同名牌', triple: '三张同名牌', five: '五张不同的牌' }
/** 「对谁用了什么」；人名由 who 给出。hit：这次攻击生效后由谁连续进行几个回合 */
export function phrase(p: Pick<Pending, 'what' | 'target' | 'want' | 'broadcast'>, who: (seat: Seat) => string, hit?: { seat: Seat; turns: number }): string {
  switch (p.what) {
    case 'favor': return `向${who(p.target!)}索取一张牌`
    case 'pair': return `用两张同名牌偷${who(p.target!)}一张牌`
    case 'triple': return `用三张同名牌点名要${who(p.target!)}的${nameOf(p.want!)}`
    case 'five': return `用五张不同的牌，从弃牌堆拿${nameOf(p.want!)}`
    case 'attack': return hit ? `攻击${who(hit.seat)}，要${who(hit.seat)}连续进行 ${hit.turns} 个回合` : '打出攻击，把回合推给下家'
    case 'skip': return '打出跳过，这回合不摸牌'
    case 'shuffle': return '打出洗牌'
    case 'future': return p.broadcast ? '公开预报，若通过则公开顶牌并私看后三张' : '打出透视未来，要看最上面 3 张'
  }
}
const at = (seat: Seat) => ` @${seat} `
const percent = (v: number) => `${Math.round(v * 100)}%`
const cardAt = (id: number) => `.kit .mine [data-card="${id}"]`

/** viewer：复盘选了某人的视角，而这一步是别人走的。只说他当时看得到的 */
export function explain(s: KittensState, seat: Seat, a: KittensAction, viewer?: Seat): Explained {
  if (viewer !== undefined) {
    // 不否决和慢了一步的否决都只有本人知道；说成两样，就等于告诉他谁手里有否决
    if (a.type === 'pass' || (a.type === 'nope' && a.on < (s.pending?.nopes.length ?? 0))) return { text: '在想要不要否决' }
    if (a.type === 'bury') return { text: '把炸弹猫偷偷塞回牌堆，没人知道塞在哪里' }
  }
  switch (a.type) {
    case 'play': return a.broadcast ? { text: '公开预报', why: '若未被否决，公开顶牌并私看后三张' } : explainPlay(s, seat, a.cards, a.target ?? null, a.want ?? null)
    case 'draw': {
      if (a.bottom) return { text: '从底摸一张', why: '保留当前堆顶，消耗一次底摸机会', targets: ['.kit [data-bottom]'] }
      const odds = bombOdds(s, seat), cure = s.hands[seat]?.some((c) => kindOf(c) === 'defuse')
      return { text: '摸一张牌，结束这个回合', why: odds === 0 ? '你知道最上面这张不是炸弹' : `下一张是炸弹的概率 ${percent(odds)}${cure ? '，手里还有拆弹兜底' : '，暂时不值得用掉躲避牌'}`, targets: ['.kit [data-deck]'] }
    }
    case 'nope': {
      const p = s.pending
      if (!p) return { text: '打出否决' }
      const count = p.nopes.length
      if (a.on < count) return { text: '也想否决，但有人抢先了一步，牌还在手里' }
      if (!count) return { text: `否决${at(p.seat)}的${MOVE_NAMES[p.what]}`, why: p.target === seat || (p.what === 'attack' && nextAlive(s, p.seat) === seat) ? '这一下冲着你来，生效的损失比一张否决大' : '不能让他这么轻松地得手', targets: ['.kit [data-nope]'] }
      return { text: `否决${at(p.nopes.at(-1)!.seat)}的否决，让${MOVE_NAMES[p.what]}${standing(p) ? '再次失效' : '重新生效'}`, why: standing(p) ? '这次行动对你不利，值得再挡一次' : '这次行动对你很重要', targets: ['.kit [data-nope]'] }
    }
    case 'pass': return { text: '不否决', why: s.pending && !standing(s.pending) ? '这次行动已经被否决，不用再管' : '这次行动对你影响不大，否决留给更要紧的时候', targets: ['.kit [data-pass]'] }
    case 'settle': return s.pending ? { text: '时间到，开始结算' } : { text: '时间到，随机交出一张牌' }
    case 'give': return { text: s.ask ? `交给${at(s.ask.seat)}一张牌` : '交出一张牌', why: s.hands[seat]?.includes(a.card) ? `${nameOf(kindOf(a.card))}是你手里用处最小的一张` : undefined, targets: [cardAt(a.card)] }
    case 'bury': {
      const mine = s.turns - 1, spot = a.at === 0 ? '最上面' : a.at === s.left ? '最下面' : `第 ${a.at + 1} 张`
      const heir = nextAlive(s, seat)
      return { text: `把炸弹猫塞回${spot}`, why: a.at === mine ? `${mine ? `你自己再摸 ${mine} 张之后，` : ''}正好轮到${at(heir)}摸到它` : a.at < mine ? '小心，这个位置会先轮到你自己' : '让大家猜不到它在哪里', targets: ['.kit .bury'] }
    }
  }
}
function explainPlay(s: KittensState, seat: Seat, cards: number[], target: Seat | null, want: Kind | null): Explained {
  const targets = [...cards.map(cardAt), ...(target === null ? [] : [`.kit [data-seat="${target}"]`])]
  const move = moveOf(cards), odds = bombOdds(s, seat), top = s.known[seat]?.[0] ?? null
  if ('why' in move) return { text: '打出手牌', targets }
  const risk = top !== null && isBomb(top) ? '你知道最上面就是炸弹猫' : `下一张是炸弹的概率 ${percent(odds)}`
  const name = nameOf(kindOf(cards[0]!))
  switch (move.what) {
    case 'attack': { const total = attackTurns(s); return { text: `打出攻击，让${at(nextAlive(s, seat))}连续进行 ${total} 个回合`, why: `${risk}，不摸牌还能把危险送给下家`, targets } }
    case 'skip': return { text: '打出跳过，这回合不摸牌', why: s.turns > 1 ? `${risk}；跳过之后还剩 ${s.turns - 1} 个回合` : `${risk}，躲开这一次`, targets }
    case 'shuffle': return { text: '打出洗牌，把牌堆洗混', why: top !== null && isBomb(top) ? '最上面是炸弹猫，洗开它' : '打乱别人看过或记住的顺序', targets }
    case 'future': return { text: '打出透视未来，看最上面 3 张', why: `${risk}，先看清楚再决定摸不摸`, targets }
    case 'favor': return { text: `向${at(target!)}索取一张牌`, why: s.counts[target!]! <= 2 ? '他手牌很少，挑不出没用的牌' : '用一张换一张，还能让对方少一张', targets }
    case 'pair': return { text: `打出两张${name}，偷${at(target!)}一张牌`, why: `他有 ${s.counts[target!]} 张手牌，随机偷一张`, targets }
    case 'triple': return { text: `打出三张${name}，点名要${at(target!)}的${nameOf(want!)}`, why: want === 'defuse' ? '每人开局都有一张拆弹，拿过来就是多一条命' : '他有就必须给', targets }
    case 'five': return { text: `打出五张不同的牌，从弃牌堆拿${nameOf(want!)}`, why: want === 'defuse' ? '弃牌堆里有拆弹，拿回来就是多一条命' : '这张比打出去的几张更有用', targets: [...targets, '.kit [data-pile]'] }
  }
}

/** 终局构成：熬过一名对手得 1 分，其余是参考数据 */
export function summarize(s: KittensState): Summary {
  const total = s.alive.length
  return { breakdown: [
    { label: '熬过的对手', values: s.alive.map((a, i) => (a ? total - 1 : Math.max(0, s.outs.indexOf(i)))) },
    { label: '拆弹次数', values: [...s.stats.defused], plain: true },
    { label: '否决次数', values: [...s.stats.noped], plain: true },
    { label: '打出的牌', values: [...s.stats.played], plain: true },
  ] }
}

/** 记录面板里的一行 */
export function record(s: KittensState['log'][number], who: (seat: Seat) => string): string {
  switch (s.type) {
    case 'draw': return '摸了一张牌'
    case 'defuse': return '摸到炸弹猫，用拆弹保住了命'
    case 'bury': return '把炸弹猫偷偷塞回了牌堆'
    case 'out': return '摸到炸弹猫，出局'
    case 'future': return '打出透视未来'
    case 'attack': return s.ok && s.target !== null ? `攻击了${who(s.target)}` : '打出攻击'
    default: return `${phrase({ what: s.type, target: s.target, want: s.want }, who)}${s.ok && s.hit === false ? '，但他没有' : ''}`
  }
}
