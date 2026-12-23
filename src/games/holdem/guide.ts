import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '用 2 张底牌加 5 张公共牌凑出最大的 5 张，或者让其他人都弃牌，把底池里的积分赢过来。',
  flow: [
    { title: '看底牌', text: '每人两张，只有自己看得到' },
    { title: '四轮下注', text: '翻牌前、翻牌、转牌、河牌，每轮可以过牌、跟注、加注或弃牌' },
    { title: '摊牌比大小', text: '七张里选最好的五张，最大的拿走底池' },
  ],
  legend: { title: '桌上的标记', items: [
    { color: '#f8fafc', label: '庄', text: '按钮位，每手顺移一位，翻牌后最后行动' },
    { color: '#2563eb', label: '小', text: '小盲，发牌前先下一半的注' },
    { color: '#f59e0b', label: '大', text: '大盲，发牌前先下一整注，翻牌前最后行动' },
  ] },
  tour: [
    { title: '你的两张底牌', text: '旁边会随时告诉你眼下能凑出的最佳牌型，用到的五张牌都会亮起金边。' },
    { title: '公共牌和底池', text: '五张公共牌大家共用。有人全下时底池会分成主池和边池，各池分开比。' },
    { title: '在这里下注', text: '拖滑条或点快捷金额来加注。跟注前看一眼赔率：胜率超过它给的数字就不亏。不清楚牌型大小，点「牌型」。' },
  ],
}
