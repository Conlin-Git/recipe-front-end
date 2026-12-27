import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import { engine } from './engine'
import { explain, summarize } from './explain'
import { guide } from './guide'

export default {
  engine,
  view: () => import('./View.vue'),
  soloSeats: [2, 3, 4],
  options: [
    { key: 'land', label: '领地', hint: '六张领地分区不同，打法偏向也不同', type: 'select', choices: [{ value: 'same', label: '所有人用同一张' }, { value: 'each', label: '每人一张不同的' }] },
    ...extensionFields('burgundy'),
  ],
  explain,
  summarize,
  hint: true,
  undo: true,
  guide,
  rules: [
    { title: '目标', items: ['用板块填满自己的领地。共 5 个阶段、每阶段 5 轮，最后分数最高的人获胜；同分时领地空格多的胜，还相同就行动顺序靠后的胜。'] },
    { title: '每一轮', items: [
      '所有人掷两颗骰子，另有一颗白骰决定新货物放进几号仓库。航线上走得最远的人先行动。',
      '每颗骰子做一个动作：从同点数的仓库拿一块板块；把暂存区的板块放进领地；卖掉同点数的全部货物；雇 2 个工人。',
      '每花 1 个工人，骰点加减 1，1 和 6 相连。',
      '每回合还可以花 2 银，从中央黑市买一块板块。暂存区只有 3 格，满了要先丢一块。',
    ] },
    { title: '放板块', items: ['颜色相同、骰点相同，并且挨着已经放好的板块。', '同一片城区不能有两座相同的建筑。'] },
    { title: '六类板块', items: [
      '城堡：马上再做一个任意点数的动作。',
      '矿场：每个阶段结束时给 1 银。',
      '船：搬走一个仓库的货物，并在航线上前进一格。货物最多存 3 种：已经有的种类都装得下，新的种类装不下时先装数量多的，其余留在仓库。',
      '牧场：按动物数得分，同一片牧场里相同的动物会再计一次。',
      '建筑：八种，各有即时效果。',
      '修道院：二十六种，提供长期能力或终局得分。',
    ] },
    { title: '得分', items: [
      '填满一片区域：1 到 8 格分别得 1、3、6、10、15、21、28、36 分，再加当前阶段的 10、8、6、4、2 分。',
      '第一个填满某种颜色全部格子的人得 5 / 6 / 7 分（2 / 3 / 4 人局），第二个得 2 / 3 / 4 分。',
      '卖货：每块得 2 / 3 / 4 分（2 / 3 / 4 人局），每次卖货另得 1 银。',
      '终局：剩余货物和银各 1 分，每 2 个工人 1 分，再加修道院得分。',
    ] },
    { title: '操作', items: ['点一颗骰子，能做的事都会亮起来。用加减号预览花工人调整后的选择。', '点任意板块可以看说明，点别人的名字可以看他的领地。'] },
  ],
} satisfies GameModule
