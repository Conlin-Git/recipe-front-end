import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import type { Move } from '../shared/round'
import { engine, type State } from './engine'
import { missions, tag, unpack } from './engine'
const goal = 'Bomb Busters · 按升序读牌架，合作清空所有电线。每人开局公开一个蓝色号码。'
const flow = [
  { title: '目标', text: goal },
  {
    title: '你的行动',
    text: '选一根自己的线，再点队友牌架，号码相同就剪掉一对。黄线彼此等价。某种线只剩自己持有时可独剪，仅剩红线时安全亮出。',
  },
  {
    title: '结算',
    text: '配错要报出自己那根的号码，目标公开，引信前进一格；报过的号码留在桌上给大家参考。剪中红线或引信耗尽即失败。双探测每人一次，同一架选两根，含一根红线时另一根可保护你。',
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
  // 说清是哪一根，照着就能剪；按别人的视角复盘时不说
  explain(s: State, seat: number, a: Move, viewer?: number) {
    if (viewer != null && viewer !== seat) return { text: '@' + seat + ' 完成排线', why: tip }
    const where = (i: number) => {
      const w = s.wires[i]!
      return (w.owner === seat ? '自己' : '@' + w.owner + ' ') + '第 ' + (s.wires.filter((x) => x.rack === w.rack).indexOf(w) + 1) + ' 根' + (s.wires.some((x) => x.owner === w.owner && x.rack !== w.rack) ? '（第 ' + (w.rack + 1) + ' 架）' : '')
    }
    const say = (text: string, ...wires: number[]) => ({ text: '@' + seat + ' ' + text, why: tip, targets: wires.map((i) => `[data-hint="w${i}"]`) })
    if (a.type === 'share') return say('交出双探测，加标' + where(a.at), a.at)
    if (a.type === 'mark') return say('标记' + where(a.at) + '「' + tag(s.wires[a.at]!.value) + '」', a.at)
    if (a.type === 'solo') return say('独剪手里全部「' + tag(s.wires[a.at]!.value) + '」', a.at)
    if (a.type === 'probe') return say('用探针公开 ' + where(a.at), a.at)
    if (a.type === 'answer') return say('回应探测，选' + where(a.at), a.at)
    if (a.type === 'reveal') return say('亮出红线')
    if (a.type !== 'cut') return say('跳过')
    const [i, j, k] = unpack(a.at)
    return say('用' + where(i) + '「' + tag(s.wires[i]!.value) + '」配 ' + where(j) + (k < 0 ? '' : ' 或 ' + where(k) + '（双探测）'), i, j, ...(k < 0 ? [] : [k]))
  },
  summarize: (s: State) => ({ breakdown: [{ label: '本局得分', values: s.scores.slice() }] }),
  options: [
    { key: 'mission', label: '练习任务', type: 'select', choices: missions.map((m, value) => ({ label: m.name, value })) },
    ...extensionFields('relay'),
  ],
} satisfies GameModule
