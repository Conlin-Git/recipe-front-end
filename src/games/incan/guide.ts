import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '五轮探险后，带回营地的宝石加遗物分最高。',
  flow: [
    { title: '翻一张牌', text: '宝石由洞里的人平分，零头留在牌上' },
    { title: '同时暗选', text: '继续深入，或者带着宝石回营地' },
    { title: '一起揭晓', text: '回营的落袋，其他人再翻一张' },
  ],
  legend: { title: '探险牌', items: [
    { color: '#4fa584', label: '宝石', text: '15 张，1 到 17 颗，人越少分得越多' },
    { color: '#a63218', label: '陷阱', text: '毒蛇、蜘蛛、木乃伊、落石、火焰各 3 张；同一种出现第 2 张就塌方' },
    { color: '#c4821a', label: '遗物', text: '独自回营才能带走，前 3 件各 5 分，第 4、5 件各 10 分' },
  ] },
  tour: [
    { title: '往洞里走', text: '翻开的牌一张张铺在路上。分不完的宝石和遗物留在牌上，谁先回营谁顺路捡走。' },
    { title: '盯住陷阱', text: '同一种陷阱出现第 2 张就塌方，洞里的人这一轮全部白干。右边是再翻一张会塌方的概率。' },
    { title: '走还是留', text: '每翻一张都要选一次，全部选好才揭晓。回到营地的宝石不会再丢。' },
  ],
}
