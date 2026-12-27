import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import { engine } from './engine'
import { explain } from './explain'
import { guide } from './guide'
import type { RailState, Tally } from './rules'
import { aiDelay, OUTRO } from './timing'

export default {
  engine,
  view: () => import('./View.vue'),
  options: [
    { key: 'trains', label: '每人车厢', hint: '车厢越少，一局越快结束', type: 'select', choices: [{ value: 20, label: '20 节 · 快局' }, { value: 30, label: '30 节 · 标准' }] },
    { key: 'globe', label: '环球旅客', hint: '终局时完成车票张数最多的人加 15 分，并列都加', type: 'switch' },
    ...extensionFields('ticket'),
  ],
  soloSeats: [2, 3, 4, 5],
  explain,
  hint: true,
  undo: true,
  secrets: true,
  aiDelay,
  outro: OUTRO,
  guide,
  summarize: (s: RailState) => {
    const of = (read: (t: Tally) => number) => (s.tally ?? []).map(read)
    return { breakdown: [
      { label: '线路分', values: of((t) => t.rail) },
      { label: '完成车票', values: of((t) => t.gained) },
      { label: '未完成扣分', values: of((t) => t.lost) },
      { label: '最长铁路', values: of((t) => t.bonus) },
      ...(s.globe ? [{ label: '环球旅客', values: of((t) => t.globe ?? 0) }] : []),
      { label: '完成票数', values: of((t) => t.made.length), plain: true },
      { label: '最长连续节数', values: of((t) => t.longest), plain: true },
    ] }
  },
  rules: [
    { title: '可选扩展', items: ['换乘枢纽全桌只奖一次。首位用自己的线路把标记城市直连两个不同邻城的玩家立刻得分。','临时联运允许用两张同色的其他普通牌抵一张主色牌，仅限三节及以上线路，不能混用机车。'] },
    { title: '目标', items: ['在 24 座城市之间占铁路，完成手里的秘密车票。分数来自线路、车票和最长铁路，总分最高的人获胜。', '地图是为这款游戏设计的示意图，线路和长度都不对应真实铁路。'] },
    { title: '开局', items: ['每人 30 节车厢（快局 20 节）、4 张车厢牌，再发 3 张车票：两张普通、一张长线。至少留下 2 张，大家同时选。', '长线只在开局发，退掉和没发出去的都不再使用。'] },
    { title: '你的回合：三选一', items: ['摸车厢牌、占一条铁路、抽车票，每回合只做一件。', '三件都做不了时才可以跳过。所有人连着跳过，对局就结束。'] },
    { title: '摸车厢牌', items: ['从五张明牌或牌堆里一共摸 2 张，拿走明牌后马上补一张。', '明牌里的彩虹机车算两张：第一张拿了它就结束，第二张也不能拿它。牌堆里摸到机车不受限制。', '明牌里有 3 张或更多机车时，五张全部弃掉重翻。剩下的牌凑不出合格的五张时就保持原样。', '牌堆空了，把弃牌洗回去继续摸。五色各 20 张，机车 14 张。'] },
    { title: '占铁路', items: ['打出和线路长度一样多的同色牌，机车可以顶任意张。有颜色的线路只收那种颜色，灰色线路收任意一种颜色，但不能混色。', '放上自己的车厢，立即得分：1–6 节分别是 1、2、4、7、10、15 分。不要求和自己已有的线路相连。', '两条并排的是双轨。2–3 人局只能用其中一条；4–5 人局两条都能用，但同一个人不能占两条。'] },
    { title: '抽车票', items: ['从票堆抽 3 张，不足 3 张就有几张抽几张，至少留下 1 张，其余放回票堆底。', '车票上的两座城市被你自己的线路连起来就算完成，走哪条路都行。完成时只有你自己知道，终局才公开。'] },
    { title: '最后一轮', items: ['有人回合结束时剩 2 节或更少车厢，就触发最后一轮：包括他自己在内，每人再走一个回合。'] },
    { title: '终局计分', items: ['完成的车票加上票面分，没完成的扣掉票面分。', '最长连续铁路加 10 分：每段线路只算一次，同一座城市可以重复经过。并列的都加。', '开了「环球旅客」房规：完成车票张数最多的人再加 15 分，并列都加；全场一张都没完成就不发。只看张数，不看票面分。', '总分相同比完成的车票数，再相同比最长铁路，还相同就并列获胜。'] },
  ],
} satisfies GameModule
