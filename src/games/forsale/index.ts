import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import { engine } from './engine'
import { explain, summarize } from './explain'
import { guide } from './guide'
import { type ForsaleState, revealMs, SETTLE_MS } from './rules'

/** 新一轮刚开始、还没人动过：AI 等上一轮的结算动画放完再出手 */
function aiDelay(s: ForsaleState): number {
  if (s.phase === 'sell') return s.picks.done.some(Boolean) ? 120 : s.round > 1 ? revealMs(s.houses.length) : SETTLE_MS + 2600
  const fresh = !s.takers.length && s.bids.every((bid) => bid === 0)
  return fresh && s.round > 1 ? SETTLE_MS + 500 : 900
}

export default {
  engine,
  view: () => import('./View.vue'),
  options: [
    { key: 'limit', label: '卖房选牌限时', hint: '到时间没选的，自动卖出手里编号最小的房产', type: 'select', choices: [{ value: 0, label: '不限' }, { value: 30, label: '30 秒' }, { value: 60, label: '60 秒' }] },
    ...extensionFields('forsale'),
  ],
  soloSeats: [3, 4, 5, 6],
  aiDelay,
  // 最后一轮齐翻、发完支票再弹结算
  outro: 5400,
  explain,
  summarize,
  hint: true,
  undo: true,
  secrets: true,
  guide,
  rules: [
    { title: '目标', items: ['先用硬币买房，再拿房产换支票。1 枚硬币等于 1 万。', '房产全部卖完后，支票合计加剩余硬币最多的人获胜；一样多时比剩余硬币，再一样就并列。'] },
    { title: '牌和硬币', items: ['房产 30 套，编号 1 到 30，编号越大越豪华。', '支票 30 张：0、2、3……15 万，每种两张。', '3 人局两种牌各随机拿走 6 张，4 人局各拿走 2 张，5 人和 6 人局全部用上。拿走了哪些不公开。', '起始硬币：3 人和 4 人局每人 18 枚，5 人和 6 人局每人 14 枚。还剩多少只有自己知道，出价是公开的。'] },
    { title: '第一阶段：买房', items: ['每轮翻出和人数一样多的房产，从低到高排好，从起始玩家开始轮流行动。', '轮到你时，要么出一个比当前最高价更高的价，要么弃权。出价不能超过自己的硬币。', '弃权：拿走场上编号最小的房产，付出自己出价的一半（向上取整），另一半拿回来。例如出过 3 枚就付 2 枚、拿回 1 枚；出过 1 枚就付 1 枚。没出过价就弃权，一枚都不用付。', '最后剩下的一个人付出全额，拿走最好的房产，并成为下一轮的起始玩家。', '每人每轮正好得到一套。房产全部买完，进入第二阶段。'] },
    { title: '第二阶段：卖房', items: ['每轮翻出和人数一样多的支票，所有人同时暗选一套自己的房产。选好后还可以换，直到所有人都选好。', '一起亮出来，编号最大的房产领走金额最大的支票，依次往下配对。', '卖掉的房产不再使用。手里的房产全部卖完，游戏结束。'] },
    { title: '公开与保密', items: ['谁买到了哪些房产、换到了哪些支票，全程公开。', '每个人剩余的硬币，以及暗选时选了哪套，不会显示给别人。'] },
    { title: '房规', items: ['卖房选牌限时：可以设 30 秒或 60 秒，到时间还没选的人自动卖出编号最小的房产。揭晓动画的时间不算在内。'] },
    { title: '小技巧', items: ['场上房产差距小的时候不用争，早点弃权能省下硬币；差距大的时候才值得加价。', '出价是单数时，弃权要多付半枚。', '支票差价大的轮次用好房产去抢，差价小的轮次把便宜房产处理掉。'] },
    { title: '早退券与中档专场', items: ['买房阶段每人一次，出过价且首位弃权时可用券少付 1 枚。每隔指定轮数举行中档专场，最接近 15 号的房产先拿最大支票，等距时大号优先，剩余按原序分配。'] },
  ],
} satisfies GameModule
