import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import type { Move } from '../shared/round'
import { engine, type State } from './engine'
import { campHint } from './preview'
import { routes } from './engine'
const goal = "Can't Stop · 四骰两两配对，抢先锁定三条跑道。"
const flow = [
  { title: '目标', text: goal },
  {
    title: '你的行动',
    text: '开局自动掷两骰，点数最高者先行。每次掷四骰，选择一组配对。两道都能走就必须都走，同号连走两格。每回合最多开三条道，已有进度从上次扎营处继续。',
  },
  {
    title: '结算',
    text: '选择扎营才保存白子进度。若没有任何配对能前进，本回合进度全部丢失。即使白子已到顶，也要扎营才占领。',
  },
]
const tip = '锁定跑道会移走该道上其他人的标记，此后所有人都不能再走这条道。白子可以经过对手。'
export default {
  engine,
  options: extensionFields('ridge'),
  view: () => import('./View.vue'),
  landscape: true,
  hint: true,
  undo: true,
  hotseat: true,
  secrets: false,
  rules: [...flow.map(({ title, text }) => ({ title, items: [text] })), { title: '补充说明', items: [tip] },
    { title: '单道扎营与改道重掷', items: ['本回合只开一条道且已推进至少两格，扎营多走一格，最多到顶。', '有合法配对但还没选路时，可消耗一次改道重掷四骰，之前的进度保留，重掷后无路可走照常撤回本回合进度。次数整场共用。'] },
  ],
  guide: { goal, flow, tour: flow.slice(0, 2) },
  explain: (_s: State, seat: number, a: Move, _viewer?: number) => ({
    text:
      '@' +
      seat +
      ' ' +
      (a.type === 'climb'
        ? '推进 ' + routes(_s)[a.at]?.join('、') + ' 号道'
        : a.type === 'camp'
          ? (_s.soloCamp ? campHint(_s) : '扎营保存进度')
          : a.type === 'reroll' ? '消耗一次改道，重掷四骰' : '掷骰探路'),
    why: tip,
  }),
  summarize: (s: State) => ({ breakdown: [{ label: '本局得分', values: s.scores.slice() }] }),
} satisfies GameModule
