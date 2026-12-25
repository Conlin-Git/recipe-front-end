import type { GameGuide } from '../core/registry'
import { PAINT, SEAT_COLOR } from './palette'

export const guide: GameGuide = {
  goal: '攒同色车厢占下铁路，把车票上的两座城市连起来。总分最高的人获胜。',
  flow: [
    { title: '摸车厢', text: '从五张明牌或牌堆摸 2 张；明牌的机车只能单独拿' },
    { title: '占铁路', text: '打出和长度一样多的同色牌，马上得分' },
    { title: '抽车票', text: '抽 3 张，至少留 1 张。连上加分，没连上扣分' },
  ],
  legend: { title: '线路得分', items: [
    { color: PAINT[0], label: '1 / 2 / 3 节', text: '1 / 2 / 4 分' },
    { color: PAINT[1], label: '4 / 5 / 6 节', text: '7 / 10 / 15 分' },
    { color: '#c4b8a6', label: '灰色线路', text: '用任意一种颜色，但不能混着用' },
    { color: PAINT[5], label: '彩虹机车', text: '能顶任何颜色' },
    { color: SEAT_COLOR[0], label: '最长铁路', text: '终局时连续最长的人加 10 分，并列都加' },
    { color: PAINT[2], label: '环球旅客', text: '开了这条房规才有：完成车票最多的人加 15 分' },
  ] },
  tour: [
    { title: '点线路就能占', text: '每一格放一节车厢。点一条线路，够牌就能选怎么付，不够会告诉你还差几张。' },
    { title: '攒车厢，抽车票', text: '明牌五张看得见，牌堆靠运气。每回合只能在摸牌、占线、抽票里选一件事。' },
    { title: '看着自己的车票', text: '点一张车票，地图会亮出两端和最省的走法。剩 2 节车厢以下的人会触发最后一轮。' },
  ],
}
