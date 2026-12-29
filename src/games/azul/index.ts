import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import { engine, ROUND_LIMIT } from './engine'
import { explain, summarize } from './explain'
import { guide } from './guide'

export default {
  engine,
  options: extensionFields('azul'),
  view: () => import('./View.vue'),
  hotseat: true,
  outro: 3200,
  explain,
  summarize,
  hint: true,
  undo: true,
  guide,
  rules: [
    { title: '可选扩展', items: ['流彩窗从墙的第一列起每轮向右移一列，五列后循环。新铺到该列的砖逐块加分。','留白工坊每轮铺墙至少两块且地板无彩砖，扣分前加两分。先手标记仍扣分。'] },
    { title: '目标', items: [`若一直无人铺满，达到 ${ROUND_LIMIT} 轮后按相同方法计分。`, '轮流拿砖、填满样式行，把砖铺上墙得分。有人铺满一整横行后，打完这一轮就结束，分高者胜。'] },
    { title: '拿砖', items: ['从一个工厂拿走一种颜色的全部砖，剩下的推到中央；或者从中央拿走一种颜色的全部砖。', '每轮第一个从中央拿砖的人同时拿到起始标记：占地板线一格，下一轮先手。'] },
    { title: '放砖', items: ['拿到的砖放进一条样式行。一行只能有一种颜色，墙面同一行已经铺过的颜色不能再放。', '放不下的砖掉进地板线，也可以主动全部放地板。地板线依次扣 1、1、2、2、2、3、3 分，再多不扣。'] },
    { title: '铺墙计分', items: ['所有砖拿完后，每条填满的样式行移一块到墙上，其余收走；没填满的留到下一轮。', '新铺的砖按所在的横向、纵向连续长度相加得分，四周没有相邻的砖得 1 分。', '扣地板线的分，总分不会低于 0。'] },
    { title: '终局加分', items: ['每条完整横行 +2，每条完整竖列 +7，每种颜色铺满 5 块 +10。', '同分时完整横行多的人胜，仍相同则并列。'] },
    { title: '操作', items: ['先点砖，再点亮起的行。行右边写着负数，是这次会掉到地板的块数；开了流彩窗时写着正数，是铺到标记列多得的分。', '点对手的板子可以放大查看。'] },
  ],
} satisfies GameModule
