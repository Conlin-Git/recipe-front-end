import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '买卡、吸引贵族攒声望，有人到 15 分后打完这一轮，分数最高的获胜。',
  flow: [
    { title: '四选一', text: '拿宝石、保留一张卡、暗中保留牌堆顶，或者买卡' },
    { title: '越买越便宜', text: '每张卡永久提供一颗同色折扣' },
    { title: '贵族上门', text: '折扣凑够条件，贵族自动来访，得 3 分' },
  ],
  legend: { title: '拿宝石的规矩', items: [
    { color: '#2d6699', label: '三颗不同色', text: '最常用的拿法' },
    { color: '#2d7353', label: '两颗同色', text: '这种颜色至少还剩 4 颗才行' },
    { color: '#c4821a', label: '黄金', text: '保留卡时顺带得一枚，当任意颜色用' },
    { color: '#8a5a7c', label: '上限 10 个', text: '回合结束时超出的要放回' },
  ] },
  tour: [
    { title: '在这里拿宝石', text: '点三颗不同颜色的，或者同一颗点两下拿两颗，再点「拿取」。' },
    { title: '用宝石买卡', text: '左上角是分数，右上角是它提供的折扣。绿框表示现在就买得起，买不起会标出还差哪几颗。' },
    { title: '留意贵族的条件', text: '数字是需要的折扣卡张数。凑够了贵族会自己来，每位 3 分。' },
  ],
}
