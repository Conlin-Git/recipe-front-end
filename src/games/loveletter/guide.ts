import type { GameGuide } from '../core/registry'
import { ROLES } from './data'

export const guide: GameGuide = {
  goal: '让其他人出局，或者在牌堆摸空时手里的点数最大，赢一局得一枚好感徽章，先集齐的人获胜。',
  flow: [
    { title: '摸一张', text: '轮到你时自动摸牌，手里变成两张' },
    { title: '打一张', text: '两张里选一张打出，马上按牌面结算' },
    { title: '留一张', text: '剩下那张别让人猜到，局末要用它比大小' },
  ],
  legend: { title: '八个角色', items: ROLES.map((r) => ({ color: r.tone, label: `${r.id} ${r.name} ×${r.copies}`, text: r.detail })) },
  tour: [
    { title: '这是你的手牌', text: '点一张选中，再按提示选目标。需要猜牌的卫兵会多一步，随时可以取消重选。' },
    { title: '看看对手打过什么', text: '每个人打出的牌都摆在名字旁边。被侍女保护的人不能选，出局的人会亮出手牌。' },
    { title: '还剩哪些牌没露面', text: '这里一直显示每个角色还有几张不知道在哪，已经减去你手里的。猜牌前先看一眼。' },
  ],
}
