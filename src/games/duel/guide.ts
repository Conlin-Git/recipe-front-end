import type { GameGuide } from '../core/registry'

export const guide: GameGuide = {
  goal: '三条路，走通一条就赢：打到对方首都、集齐 6 种科技符号，或三个时代后总分更高。',
  flow: [
    { title: '拿一张', text: '只能拿牌阵里没被压住的牌' },
    { title: '定用途', text: '建造、弃掉换钱，或压在奇迹下把奇迹建成' },
    { title: '看露出来的', text: '翻开的新牌对手先挑，拿之前想一步' },
  ],
  legend: { title: '七类建筑', items: [
    { color: '#93602f', label: '原料', text: '产木材、泥砖、石料' },
    { color: '#8d877e', label: '加工', text: '产玻璃、纸张' },
    { color: '#d29a2e', label: '商业', text: '金币、降低买价' },
    { color: '#2d6699', label: '民政', text: '直接得分' },
    { color: '#3a8260', label: '科技', text: '符号成对拿发展标记，6 种不同直接获胜' },
    { color: '#c9452a', label: '军事', text: '每面盾把冲突标记推一格' },
    { color: '#86527a', label: '行会', text: '只在时代 III 出现，终局按双方中较多的一方计分' },
  ] },
  tour: [
    { title: '从牌阵里拿牌', text: '亮起来的牌没有被压住，点一张看看能怎么用。' },
    { title: '三种用法', text: '建造、换金币、压在奇迹下。每一项都写着最后要付多少钱，以及哪些资源要花钱买。' },
    { title: '盯着这条轨道', text: '盾牌把标记往对方首都推，推到头立刻获胜。右边是 5 个发展标记，科技符号凑成一对就能选一个。' },
  ],
}
