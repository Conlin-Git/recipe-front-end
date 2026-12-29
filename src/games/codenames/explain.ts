import type { Explained } from '../core/registry'
import type { Seat } from '../core/types'
import { currentClue, UNLIMITED, type CodenamesAction, type CodenamesState } from './engine'

export function explain(s: CodenamesState, seat: Seat, a: CodenamesAction): Explained {
  const cell = (at: number) => `.cn .board .cell:nth-child(${at + 1})`
  switch (a.type) {
    case 'resume': return { text: '有人回桌，继续行动' }
    case 'clue': return { text: `给线索「${a.word}」${a.count === UNLIMITED ? '，不限张数' : `，${a.count} 张`}`, why: a.count > 1 && a.count !== UNLIMITED ? `能同时指向 ${a.count} 个己方词，又避开了刺客` : '只指一张最稳妥', targets: ['.cn .give'] }
    case 'flip': { const clue = currentClue(s); return { text: `翻开「${s.words[a.at]}」`, why: clue ? `和线索「${clue.word}」最相关` : undefined, targets: [cell(a.at)] } }
    case 'mark': return { text: `${s.marks[seat]?.includes(a.at) ? '取消标记' : '标记'}「${s.words[a.at]}」`, targets: [cell(a.at)] }
    case 'time': return { text: s.phase === 'clue' ? '出线索超时，系统代给一条' : currentClue(s)?.picks.length ? '猜词超时，就翻到这里' : '猜词超时，一张没翻就换对方' }
    case 'stop': return { text: '收手，换对方', why: '剩下的词把握不大，再翻容易帮到对方', targets: ['.cn .guess'] }
  }
}
