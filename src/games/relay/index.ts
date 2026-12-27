import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import type { Move } from '../shared/round'
import { engine, type State } from './engine'
import { missions } from './engine'
const goal = 'Bomb Busters · 按升序读牌架，合作清空所有电线。每人开局公开一个蓝色号码。'
const flow = [
  { title: '目标', text: goal },
  {
    title: '你的行动',
    text: '选一根自己的线，再点队友牌架，号码相同就剪掉一对。黄线彼此等价。某种线只剩自己持有时可独剪，仅剩红线时安全亮出。',
  },
  {
    title: '结算',
    text: '误判公开目标并损失一格引信。剪中红线或引信耗尽即失败。双探测每人一次，同一架选两根，含一根红线时另一根可保护你。',
  },
]
const tip =
  '方桌练习关及探针为自制内容。每个装备编号剪掉一对后，全队可用一次对应探针，安全公开一根线。隐藏关中每种颜色各多标一个候选。'
export default {
  engine,
  view: () => import('./View.vue'),
  landscape: true,
  hint: true,
  undo: false,
  hotseat: false,
  secrets: true,
  rules: [...flow.map(({ title, text }) => ({ title, items: [text] })), { title: '补充说明', items: [tip] }],
  guide: { goal, flow, tour: flow.slice(0, 2) },
  explain: (_s: State, seat: number, a: Move, _viewer?: number) => ({
    text:
      '@' +
      seat +
      ' ' +
      (_viewer != null && _viewer !== seat
        ? '完成排线'
        : a.type === 'share' ? '交出双探测，额外标记蓝线' : a.type === 'mark'
          ? '标记一根蓝线'
          : a.type === 'solo'
            ? '独剪'
            : a.type === 'probe'
              ? '使用探针'
              : a.type === 'reveal'
                ? '亮出红线'
                : a.type === 'answer'
                  ? '回应探测'
                  : '与队友配对'),
    why: tip,
  }),
  summarize: (s: State) => ({ breakdown: [{ label: '本局得分', values: s.scores.slice() }] }),
  options: [
    { key: 'mission', label: '练习任务', type: 'select', choices: missions.map((m, value) => ({ label: m.name, value })) },
    ...extensionFields('relay'),
  ],
} satisfies GameModule
