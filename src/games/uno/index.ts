import type { GameModule } from '../core/registry'
import { engine } from './engine'
import { explain } from './explain'
import { guide } from './guide'

export default {
  engine,
  view: () => import('./View.vue'),
  // 打光手牌的那一张要慢慢落下来
  outro: 1450,
  options: [
    { key: 'stack', label: '叠加 +2 / +4', hint: '+2 可以接 +2 或 +4，+4 只能接 +4，接不上的人摸走全部', type: 'switch' },
    { key: 'playDrawn', label: '摸到能出的可以立即出', type: 'switch' },
    { key: 'drawUntil', label: '没牌可出时一直摸', hint: '摸到能出的为止', type: 'switch' },
    { key: 'swap', label: '7-0 换牌', hint: '出 7 指定一人换手牌，出 0 全体按方向传手牌', type: 'switch' },
    { key: 'challenge', label: '可以质疑变色 +4', hint: '对方有同色可出则自己摸 4，否则质疑者摸 6', type: 'switch' },
  ],
  explain,
  hint: true,
  undo: true,
  secrets: true,
  guide,
  rules: [
    { title: '目标', items: ['每人 7 张，轮流出一张和弃牌堆顶同颜色或同牌面的牌，先出完的人获胜。', '赢家收下其他人剩牌的点数：数字按面值，跳过、反转、+2 各 20，变色牌各 50。'] },
    { title: '功能牌', items: ['跳过：下一位停一回合。反转：改变出牌方向，两人时等于跳过。', '+2：下一位摸 2 张并停一回合。', '变色：任何时候都能出，指定接下来的颜色。变色 +4：指定颜色，下一位摸 4 张并停一回合。'] },
    { title: '没牌可出', items: ['点摸牌堆摸 1 张，能出就可以立即打出，也可以留着。有牌能出时也允许选择摸牌。', '摸牌堆空了会把弃牌堆洗回来。两堆都空又没人能出时，手牌点数最少的人获胜。'] },
    { title: '喊 UNO', items: ['打到只剩 1 张时要喊 UNO：剩两张时先点亮「UNO」再出牌，或者出牌后在下一位行动前补喊。', '忘了喊，其他人都可以点「抓」，被抓的人摸 2 张。', '换牌换来的 1 张不用喊。'] },
    { title: '房规', items: ['叠加：+2 可以接 +2 或 +4，+4 只能接 +4，罚张一路累计，接不上的人全部摸走。这是流行房规，官方规则没有，默认开启，开局前可以关掉。', '质疑变色 +4：对方当时有同色牌能出就由对方摸走罚张，你照常行动；否则你多摸 2 张并停一回合。叠加时同色牌里只有 +2 算能出。', '首张翻到功能牌时直接生效；翻到变色由先手选颜色；翻到变色 +4 会重新翻。'] },
  ],
} satisfies GameModule
