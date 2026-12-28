import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import type { Move } from '../shared/round'
import { engine, type State } from './engine'

const goal = '好人要放逐全部狼人。6 至 8 人有两狼，9 至 10 人有三狼，预言家和守卫各一名，其余是村民。'
const play = '夜间同时行动。狼人选目标，同票随机。守卫可自守但不能连守一人。预言家查验身份，天亮后点查看身份。村民点闭眼。'
const scoring = '白天语音发言并表态，再一起暗投，公开票型，平票不放逐。狼人占在场人数一半或存活十天就赢。离场后请保持安静。'
const tip = '预言家可以用白天的指认提示自己的查验结果。'
const flow = [
  { title: '看桌面', text: goal },
  { title: '轮到你', text: play },
  { title: '结算', text: scoring },
]

export default {
  engine,
  options: [...extensionFields('werewolf')],
  view: () => import('./View.vue'),
  landscape: true,
  hint: true,
  undo: false,
  hotseat: false,
  secrets: true,
  rules: [...flow.map(({ title, text }) => ({ title, items: [text] })), { title: '小窍门', items: [tip] }],
  guide: { goal, flow, tour: [flow[0]!, flow[1]!] },
  explain(s: State, seat: number, a: Move, viewer?: number) {
    if (viewer != null && viewer !== seat) return { text: '@' + seat + ' 完成了行动', why: tip }
    const night: Record<string, string> = { 狼人: '袭击', 预言家: '查验', 守卫: '守护' }
    const act = a.type === 'night' ? night[s.roles[seat]!] ?? '闭眼等天亮' : a.type === 'talk' ? '指认' : '投给'
    return a.at < 0 || (a.type === 'night' && !night[s.roles[seat]!])
      ? { text: '@' + seat + ' ' + (a.type === 'night' ? '闭眼等天亮' : '结束发言'), why: tip }
      : { text: '@' + seat + ' ' + act + ' ' + (a.at + 1) + ' 号', why: tip, targets: [`[data-hint="s${a.at}"]`] }
  },
  summarize: (s: State) => ({ breakdown: [{ label: '本局得分', values: s.scores.slice() }] }),
} satisfies GameModule
