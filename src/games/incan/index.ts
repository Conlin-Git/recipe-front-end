import { extensionFields } from '../core/extensions'
import type { GameModule, Summary } from '../core/registry'
import { engine } from './engine'
import { explain } from './explain'
import { guide } from './guide'
import { relicScore, type IncanState } from './rules'

export default {
  engine,
  view: () => import('./View.vue'),
  options: [
    { key: 'limit', label: '每步决定限时', hint: '到时间没选的，按继续深入处理', type: 'select', choices: [{ value: 0, label: '不限' }, { value: 15, label: '15 秒' }, { value: 30, label: '30 秒' }] },
    { key: 'openCamp', label: '公开营地存款', hint: '默认仅本人可查看，结束时统一公布。开启后全桌明分', type: 'switch' },
    { key: 'fixed', label: '新版遗物', hint: '五件遗物分别值 5、7、8、10、12 分，越晚洗入的越值钱，不再看第几件被带走', type: 'switch' },
    ...extensionFields('incan'),
  ],
  soloSeats: [3, 4, 5, 6, 7, 8],
  // 全员同时暗选：一桌 AI 挨个慢慢想会让人干等
  aiDelay: (state: IncanState) => (state.phase === 'choose' ? 120 : 650),
  outro: 4800,
  explain,
  hint: true,
  undo: true,
  secrets: true,
  summarize: (s: IncanState): Summary => ({
    breakdown: [
      ...s.log.map((round, i) => ({ label: `第 ${i + 1} 轮落袋`, values: round.gains })),
      { label: '遗物分', values: s.relics.map((_, seat) => relicScore(s, seat)) },
      { label: '遗物件数', values: s.relics.map((list) => list.length), plain: true },
      { label: '塌方丢掉的宝石', values: s.relics.map((_, seat) => s.log.reduce((n, round) => n + round.lost[seat]!, 0)), plain: true },
    ],
  }),
  guide,
  rules: [
    { title: '目标', items: ['一共探险 5 轮。每轮所有人一起进洞，边走边捡宝石，带回营地才算数。默认仅本人能清点营地，开启公开营地存款后全桌可见。', '5 轮之后，营地里的宝石（每颗 1 分）加上遗物分最高的人获胜；同分比遗物件数，再相同就并列。'] },
    { title: '探险牌', items: ['宝石 15 张：1、2、3、4、5、5、7、7、9、11、11、13、14、15、17 颗。', '陷阱 5 种：毒蛇、蜘蛛、木乃伊、落石、火焰，各 3 张。', '遗物 5 件，每轮开始时洗入 1 件。翻出来却没人带走的，这一轮结束就移除；一直没翻到的留在牌堆里，后面几轮还可能翻到。', '每轮开始都把牌重新洗好，已经移除的陷阱和遗物不回来。'] },
    { title: '翻开一张之后', items: ['宝石：洞里的人平分，除不尽的零头留在这张牌上。', '遗物：留在路上，等人独自回营时带走。', '陷阱：每种第 1 张只是警告；同一种出现第 2 张就塌方，洞里所有人这一轮还没落袋的宝石全部丢掉，这种陷阱永久移除 1 张，本轮结束。'] },
    { title: '继续还是回营', items: ['每翻完一张，洞里的人同时暗选「继续深入」或「回营地」，全部选好才一起揭晓，选了不能改。', '回营的人平分路上所有残留的宝石，除不尽的继续留在路上，再连同自己本轮的宝石一起落袋。', '恰好只有 1 个人回营时，路上的遗物归他；两个人以上同时回营，谁也拿不走遗物。', '回营后这一轮就休息了，落袋的宝石不会再丢。所有人都回营，或者牌翻完，本轮结束。'] },
    { title: '遗物分', items: ['按全场被带走的先后计分：第 1 到 3 件各 5 分，第 4、5 件各 10 分。开了「新版遗物」就不看先后，见下面的房规。'] },
    { title: '房规', items: ['每步决定限时：可以设 15 秒或 30 秒，到时间还没选的人按「继续深入」处理。翻牌动画的时间不算在内。', '新版遗物：分值跟着遗物走，太阳金盘 5 分、羽蛇金像 7 分、翡翠面具 8 分、黄金羊驼 10 分、月亮圣杯 12 分，依次在第 1 到 5 轮洗入。仍然要独自回营才拿得到。'] },
    { title: '小技巧', items: ['塌方概率按已经翻开的牌算出来，写在陷阱旁边，每个人看到的都一样。', '人越少，每张宝石牌分得越多；别人都想走的时候，留下来往往更赚。', '路上攒了不少残留或者有遗物时，早一步独自回去可能比再翻一张更划算。'] },
    { title: '双人绳桥与险地封袋', items: ['每轮首次恰有两人主动回营，可各得指定补给，不能取走路上残留。见到两种陷阱后，每人整场一次可随继续交 2 颗手中宝石，将其中一颗送回营地。'] },
  ],
} satisfies GameModule
