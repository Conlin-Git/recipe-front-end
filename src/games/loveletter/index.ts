import { extensionFields } from '../core/extensions'
import type { GameModule } from '../core/registry'
import { BARON, GUARD, KING, PRINCE } from './data'
import { engine } from './engine'
import { explain, summarize } from './explain'
import { guide } from './guide'
import type { LoveState } from './rules'

/** 出手前等上一步演完：比牌、猜牌要看结果，多留一会儿；局间给大家看清结果 */
function aiDelay(s: LoveState): number {
  if (s.phase === 'rest') return 4000
  const last = s.log.at(-1)
  if (!last) return 1500
  return last.card === BARON || last.card === PRINCE || last.card === KING ? 2700 : last.card === GUARD ? 2300 : 1700
}

export default {
  engine,
  view: () => import('./View.vue'),
  options: [{ key: 'fast', label: '快速局', hint: '目标徽章减到 2 人 4 枚、3 人 3 枚、4 人 2 枚；关掉是 2 人 7 枚、3 人 5 枚、4 人 4 枚', type: 'switch' }, ...extensionFields('loveletter')],
  soloSeats: [2, 3, 4],
  aiDelay,
  // 最后一手演完要三四秒，再留一会儿看终局小结
  outro: 6000,
  explain,
  summarize,
  hint: true,
  undo: true,
  secrets: true,
  guide,
  rules: [
    { title: '可选扩展', items: ['公开搜查每人每小局一次。卫兵亮出自己的留牌，可猜同一目标的两个不同角色，不能猜卫兵。','侍女探路可放弃保护私看牌堆顶一张，不能看开局暗弃牌。无牌可看时仍获得保护。'] },
    { title: '目标', items: ['一整场由很多小局组成，赢一局得 1 枚好感徽章，先集齐的人赢得整场。同一局里几个人同时集齐就并列获胜。', '标准目标：2 人 7 枚、3 人 5 枚、4 人 4 枚。快速局：2 人 4 枚、3 人 3 枚、4 人 2 枚。'] },
    { title: '开局', items: ['一共 16 张牌。每局先暗弃 1 张，谁都不知道是什么；两人局再明弃 3 张。', '每人发 1 张。第一局随机先手，之后由上一局的胜者先手。'] },
    { title: '回合', items: ['轮到你时自动摸 1 张，从两张里选 1 张打出，马上结算效果，然后轮到下家。', '打出的牌一直摆在各自面前，所有人都看得到。', '出局的人亮出手牌放进弃牌区，这一局不再行动，下一局照常参加。'] },
    { title: '八个角色', items: [
      '1 卫兵（5 张）：指定一名对手，猜他手里是哪种牌，不能猜卫兵；猜中则他出局。',
      '2 神父（2 张）：看一名对手的手牌，只有你看得到。',
      '3 男爵（2 张）：和一名对手比剩下的手牌，点数小的出局，相同无事。双方会知道对方的牌。',
      '4 侍女（2 张）：到你下个回合开始前，别人的牌不能选你当目标。',
      '5 王子（2 张）：指定任意一人（可以是自己）弃掉手牌再摸 1 张；弃掉公主就出局。牌堆空了摸开局暗弃的那张。',
      '6 国王（1 张）：和一名对手交换手牌。',
      '7 女伯爵（1 张）：手里同时有国王或王子时必须打出她；打出没有效果。',
      '8 公主（1 张）：打出或被弃掉就立刻出局。',
    ] },
    { title: '没有目标', items: ['其他人都被侍女保护时，卫兵、神父、男爵、国王打出没有效果；王子必须对自己用。'] },
    { title: '一局结束', items: ['只剩一人没出局时，他赢下这一局。', '轮到摸牌时牌堆已空，存活的人亮出手牌，点数最大的赢；点数相同比各自弃牌区的点数之和，还相同就都得徽章。', '每局结束后可以看清结果再继续；多人一起玩时，最多等 15 秒自动开始下一局。'] },
    { title: '操作', items: ['点手牌选中，再点亮起来的玩家当目标；卫兵还要选猜哪个角色。每一步都可以取消。', '你确切知道的牌会显示在那位玩家旁边；有人看过你的牌，也会在你的手牌上标出来。'] },
  ],
} satisfies GameModule
