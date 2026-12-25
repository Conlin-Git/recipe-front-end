/** 动作说明与终局总结。只有「自己看自己」时才说出投了什么、出了什么，其他视角一律只说做了这件事。 */
import type { Explained, Summary } from '../core/registry'
import type { Seat } from '../core/types'
import { maskOf, read } from './belief'
import { GOAL, needOf, sizeOf } from './data'
import { type AvalonAction, type AvalonState, isEvil, playersOf, questsOf, tallyOf } from './rules'

const names = (seats: readonly Seat[]) => seats.map((seat) => `@${seat}`).join('、')
const seatOn = (seat: Seat) => `.av [data-seat="${seat}"]`

/** 照我知道的事，这支队伍能完成任务的把握，取整到 5% */
function odds(s: AvalonState, seat: Seat, team: readonly Seat[]): number {
  const role = s.roles[seat]
  if (!role || !team.length) return 0
  return Math.round(read(s, { seat, role }, 1).mine.clean(maskOf(team), needOf(playersOf(s), s.round)) * 20) * 5
}
const sureness = (p: number) => (p >= 95 ? '几乎可以放心' : p <= 5 ? '几乎一定会失败' : `能成功的把握约 ${p}%`)
function teamWhy(p: number, wise: boolean): string {
  if (wise) return p >= 50 ? '避开了你看到的坏人，旁人看着也合理' : '带上一个你看到的坏人做掩护，别显得太准'
  return p <= 5 ? '每一组都不太稳，先看看大家怎么投' : `按投票和任务结果推算，这一组${sureness(p)}`
}
function voteWhy(p: number, ok: boolean, wise: boolean): string {
  if (!wise) return `按投票和任务结果推算，这支队伍${sureness(p)}`
  if (ok) return p >= 50 ? '队里没有你看到的坏人' : '明知有坏人也先跟着大家投，免得刺客看出你知情'
  return p >= 50 ? '队伍其实还行，偶尔反对一次更像不知情的人' : '队里有你看到的坏人'
}

export function explain(s: AvalonState, seat: Seat, a: AvalonAction): Explained {
  /** 这份状态就是他本人的视角，才能谈他的身份和想法 */
  const own = s.viewer === seat && !!s.roles[seat], bad = own && isEvil(s.roles[seat]), wise = own && s.roles[seat] === 'merlin'
  switch (a.type) {
    case 'team': {
      const targets = [...a.seats.map(seatOn), '.av [data-act="send"]'], text = `派 ${names(a.seats)} 去做任务`
      if (!own) return { text, targets }
      const inside = a.seats.filter((x) => x === seat || s.marks[x] === 'ally').length
      return { text, why: bad ? (inside ? `队里有 ${inside} 个自己人，其余的人看着可信，容易通过` : '先派一支看着可信的队伍，替自己攒信任') : teamWhy(odds(s, seat, a.seats), wise), targets }
    }
    case 'vote': {
      if (!own) return { text: '投下一票，翻开之前谁也看不到' }
      const text = a.ok ? '投同意' : '投反对', targets = [`.av [data-vote="${a.ok ? 'yes' : 'no'}"]`]
      if (s.rejects >= 4) return { text, why: '已经连续否决四次，再被否决坏人就直接赢了', targets }
      if (bad) return { text, why: a.ok ? '这支队伍对坏人有利，或者跟着大家投更不显眼' : '这支队伍对坏人不利，或者反对一下更像好人', targets }
      return { text, why: voteWhy(odds(s, seat, s.team), a.ok, wise), targets }
    }
    case 'card': {
      if (!own) return { text: '交出一张任务牌' }
      const { good, evil } = tallyOf(s), targets = [`.av [data-quest="${a.ok ? 'ok' : 'fail'}"]`]
      if (!bad) return { text: '出成功', why: '好人只能出成功', targets }
      if (a.ok) return { text: '出成功', why: '这次先藏着，或者把动手的机会留给同伙，免得一起暴露', targets }
      return { text: '出失败', why: evil === GOAL - 1 ? '再失败一次坏人就赢了' : good === GOAL - 1 ? '好人再成功一次就完成任务了，不能再藏' : '让这次任务失败，先拿下一分', targets }
    }
    case 'look': {
      const text = `用湖中仙女查 @${a.seat}，查完归他拿着`, targets = [seatOn(a.seat), '.av [data-act="look"]']
      if (!own) return { text, targets }
      return { text, why: bad ? (s.marks[a.seat] === 'ally' ? '他是自己人，交给他，好人就少查一次' : '大家都拿不准他，查他看着像好人在找坏人') : wise ? '旁人都拿不准他，查他不会显得你早就知道' : '你最拿不准他是好是坏，查清楚最有用', targets }
    }
    case 'stab': return { text: `指认 @${a.seat} 是梅林`, why: own ? '他的投票和组队最像早就知道谁是坏人' : undefined, targets: [seatOn(a.seat), '.av [data-act="stab"]'] }
    default: return { text: `组队超时，随机派出 ${sizeOf(playersOf(s), s.round)} 个人` }
  }
}

/** 没有得分可言：列几项公开数据当参考。任务比分、刺杀结果和各人身份写在 result 的那句总结里 */
export function summarize(s: AvalonState): Summary {
  const quests = questsOf(s), row = (label: string, count: (seat: Seat) => number) => ({ label, values: s.roles.map((_, i) => count(i)), plain: true })
  return { breakdown: [
    row('参加任务', (i) => quests.filter((q) => q.team.includes(i)).length),
    row('其中失败', (i) => quests.filter((q) => !q.ok && q.team.includes(i)).length),
    row('当队长', (i) => s.log.filter((p) => p.leader === i).length),
    row('投同意', (i) => s.log.filter((p) => p.votes[i]).length),
    row('投反对', (i) => s.log.filter((p) => !p.votes[i]).length),
    ...(s.lady ? [row('用湖中仙女查人', (i) => s.lady!.looks.filter((l) => l.by === i).length)] : []),
  ] }
}
