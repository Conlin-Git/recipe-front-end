import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '先把自己队的词全部翻开；谁翻到刺客，谁立刻输。',
  flow: [
    { title: '队长给线索', text: '一个词加一个数字，指向几张己方词' },
    { title: '队员翻牌', text: '猜中继续，最多翻「数字 + 1」张' },
    { title: '翻错换边', text: '翻到路人或对方的词，回合结束' },
  ],
  legend: { title: '四种身份', items: [
    { color: '#cc4122', label: '红队', text: '单数座位，先手 9 张、后手 8 张' },
    { color: '#2d6699', label: '蓝队', text: '双数座位' },
    { color: '#d9c08f', label: '路人', text: '翻到就换边' },
    { color: '#211b16', label: '刺客', text: '翻到立刻输' },
  ] },
  tour: [
    { title: '25 个词，藏着身份', text: '队长能看到每张卡底部的色条，队员看不到。' },
    { title: '线索显示在这里', text: '例如「海洋 2」，表示有两张己方词和海洋有关。' },
    { title: '在这里行动', text: '队长写线索；队员先点一张词卡，再点「翻开」。拿不准可以先标记，只有本队看得到。' },
  ],
}
