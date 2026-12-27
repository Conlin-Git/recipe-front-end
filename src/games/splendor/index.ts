import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import { engine } from './engine'
import { explain, summarize } from './explain'
import { guide } from './guide'

export default {
  engine,
  options: extensionFields('splendor'),
  view: () => import('./View.vue'),
  hotseat: true,
  // 贵族起身、鞠躬、坐下
  outro: 1500,
  explain,
  summarize,
  hint: true,
  undo: true,
  secrets: true,
  guide,
  rules: [
    { title: '目标', items: ['买发展卡、吸引贵族攒声望。有人到 15 分后打完当前这一轮，分数最高的获胜。', '同分时发展卡更少的获胜，仍然相同则并列。'] },
    { title: '每回合四选一', items: ['拿 3 颗不同颜色的宝石；银行剩的颜色不足 3 种时，有几种拿几种。', '拿 2 颗同色宝石，要求这种颜色当时至少还有 4 颗。', '保留一张桌面上的卡，或直接保留牌堆顶（别人看不到内容）。最多同时保留 3 张；黄金还有剩时顺带得 1 枚。', '买下一张桌面上的卡或自己保留的卡。'] },
    { title: '折扣与黄金', items: ['每张发展卡永久提供一颗对应颜色的折扣，卡越多越便宜。', '黄金可以当任意颜色用。付款自动按最省黄金的方案计算。'] },
    { title: '上限与贵族', items: ['回合结束时宝石加黄金超过 10 个，要放回多余的。', '回合结束时折扣达到贵族要求，贵族自动来访，得 3 分；同时满足多位时选一位，每回合最多一位。'] },
    { title: '操作', items: ['点银行里的宝石选取，同一颗点两下是拿两颗，再点「拿取」确认。', '点卡片看能不能买：绿框表示买得起，买不起会直接标出还差哪几颗。', '点牌堆可以暗中保留堆顶那张。', '连续 20 轮没有人买卡时，按当前分数结算。'] },
    { title: '巡回展柜与熟客委托', items: ['第 1 轮从市场第 1 列开始轮换，直接购买该列卡可从银行再拿对应折扣色 1 颗，持有上限仍为 10。买下自留卡达到指定张数时一次性奖励 1 声望。'] },
  ],
} satisfies GameModule
