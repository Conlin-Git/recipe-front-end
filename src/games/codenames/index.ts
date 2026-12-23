import { request } from '../../api/request'
import { useAuthStore } from '../../stores/auth'
import type { GameModule } from '../core/registry'
import type { Seat } from '../core/types'
import { ASSASSIN, clueProblem, currentClue, engine, NEUTRAL, UNLIMITED, type CodenamesAction, type CodenamesState } from './engine'

/** 同一条线索只问一次模型，后续翻牌按返回的把握顺序往下走 */
let plan: { key: string; words: string[] } | null = null

function post<T>(path: string, body: object): Promise<T> {
  // 游客没有登录令牌，请求必然 401，直接走本地 AI
  if (!useAuthStore().token) throw new Error('未登录')
  return request<T>(path, { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) })
}

/** 大模型队长与队员。返回内容一律在本地复核，不合法就抛错，由会话退回规则 AI。 */
async function remoteAi(s: CodenamesState, _seat: Seat): Promise<CodenamesAction> {
  const closed = s.words.map((word, at) => ({ word, at, color: s.key[at] })).filter(({ at }) => !s.open[at])
  if (s.phase === 'clue') {
    const of = (color: number) => closed.filter((c) => c.color === color).map((c) => c.word)
    const used = s.history.map((h) => h.word)
    const answer = await post<{ clue: string; count: number }>('/party/codenames/clue', { mine: of(s.turn), theirs: of(1 - s.turn), neutral: of(NEUTRAL), assassin: of(ASSASSIN)[0], used })
    const word = String(answer?.clue ?? '').trim()
    const problem = clueProblem(s, word, answer?.count)
    if (problem || used.includes(word) || answer.count < 1) throw new Error(problem ?? '线索无效')
    return { type: 'clue', word, count: Math.min(answer.count, of(s.turn).length) }
  }
  const clue = currentClue(s)
  if (!clue || clue.count === 0) throw new Error('这条线索交给本地 AI')
  const goal = clue.count === UNLIMITED ? 4 : clue.count
  if (clue.picks.length >= goal) return { type: 'stop' }
  const key = `${s.words.join()}|${s.history.length}|${clue.word}`
  if (plan?.key !== key) {
    const answer = await post<{ guesses: string[] }>('/party/codenames/guess', { clue: clue.word, count: goal, words: closed.map((c) => c.word) })
    const words = Array.isArray(answer?.guesses) ? answer.guesses.filter((w) => closed.some((c) => c.word === w)) : []
    if (!words.length) throw new Error('没有有效的猜测')
    plan = { key, words }
  }
  const next = plan.words.map((w) => closed.find((c) => c.word === w)).find(Boolean)
  if (next) return { type: 'flip', at: next.at }
  if (clue.picks.length) return { type: 'stop' }
  throw new Error('没有有效的猜测')
}

export default {
  engine,
  view: () => import('./View.vue'),
  remoteAi,
  soloSeats: [2, 4, 6, 8],
  options: [{ key: 'aiSpymaster', label: '队长由系统担任', hint: '所有人都当队员来猜。某队只有一个人时自动开启', type: 'switch' }],
  rules: [
    { title: '目标', items: ['桌上 25 个词，每个词背后藏着一个身份：先手队 9 张、后手队 8 张、路人 7 张、刺客 1 张。', '最先把自己队的词全部翻开的一方获胜。谁翻到刺客，谁立刻输。'] },
    { title: '分队', items: ['座位号单数红队、双数蓝队，每队最靠前的座位当队长，其余是队员。', '队长能看到所有身份，队员看不到。两个人玩时，队长由系统担任，你们各带一队对战。'] },
    { title: '出线索', items: ['队长说一个词加一个数字，例如「海洋 2」，表示有两张己方词和海洋有关。', '线索是 2–6 个汉字或一个英文单词，不能和场上还没翻开的词相同或互相包含。', '数字 0 表示「己方词都和它无关」；选无限则不限翻牌次数。'] },
    { title: '猜词', items: ['队员每轮至少翻一张。猜中己方可以继续，最多翻「数字 + 1」张，也可以随时收手。', '翻到路人或对方的词，回合立即结束；翻到对方的词等于替对方找人。', '拿不准时先「标记」，只有本队看得到，方便商量。'] },
    { title: '操作', items: ['点一下词卡选中，再点一次翻开；选中后也可以点下方的「标记」。', '队长看到的色条是身份提示，整张变色并翻面才算猜出。'] },
  ],
} satisfies GameModule
